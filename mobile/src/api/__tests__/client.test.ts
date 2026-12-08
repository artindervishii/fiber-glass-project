import { onlineManager } from '@tanstack/react-query';

import { api, registerAuthHooks, unwrap } from '../client';
import { LANGUAGES, resources } from '@/i18n/resources';

import { API_ERROR_CODES, ApiError, apiErrorFromResponse, errorMessageKey, toApiError } from '../errors';
import { createQueryClient, shouldRetry } from '../queryClient';
import { installFetch, jsonResponse, problemResponse } from './testServer';

jest.mock('../config', () => ({
  ...jest.requireActual('../config'),
  getApiBaseUrl: () => 'http://api.test',
}));

// The fallback schema only types the auth endpoints; tests call a self-service path untyped.
type LooseClient = {
  GET: (path: string, init?: object) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
};
const loose = api as unknown as LooseClient;

afterEach(() => {
  registerAuthHooks(null);
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

function signedIn() {
  registerAuthHooks({
    getAccessToken: () => 't',
    refresh: jest.fn(),
    onSessionExpired: jest.fn(),
    onPasswordChangeRequired: jest.fn(),
  });
}

/** fetch that never gets a connection: rejects like React Native's fetch does. Records when it was called. */
function failConnections(message = 'Network request failed') {
  const calledAt: number[] = [];
  globalThis.fetch = jest.fn(async () => {
    calledAt.push(Date.now());
    throw new TypeError(message);
  }) as unknown as typeof fetch;
  return calledAt;
}

/** Fake clock only: promise jobs run for real, so the request chain never waits on the fake clock. */
function fakeClock() {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
}

/** Settles `promise` by moving the fake clock forward in small steps (bounded). */
async function settle<T>(promise: Promise<T>, stepMs = 100, maxMs = 60_000): Promise<T> {
  let done = false;
  const tracked = promise.finally(() => {
    done = true;
  });
  for (let elapsed = 0; !done && elapsed < maxMs; elapsed += stepMs) {
    await jest.advanceTimersByTimeAsync(stepMs);
  }
  return tracked;
}

describe('authenticated client', () => {
  it('sends the bearer token', async () => {
    const server = installFetch({ 'GET /api/v1/me': () => jsonResponse(200, { ok: true }) });
    registerAuthHooks({
      getAccessToken: () => 'token-1',
      refresh: jest.fn(),
      onSessionExpired: jest.fn(),
      onPasswordChangeRequired: jest.fn(),
    });

    await expect(unwrap(loose.GET('/api/v1/me'))).resolves.toEqual({ ok: true });
    expect(server.calls[0]?.headers.get('Authorization')).toBe('Bearer token-1');
  });

  it('refreshes once for concurrent 401 AUTH_TOKEN_EXPIRED and retries each request once', async () => {
    let token = 'old';
    const server = installFetch({
      'GET /api/v1/me': (request) =>
        request.headers.get('Authorization') === 'Bearer new'
          ? jsonResponse(200, { ok: true })
          : problemResponse(401, 'AUTH_TOKEN_EXPIRED'),
    });
    const refresh = jest.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      token = 'new';
      return token;
    });
    const onSessionExpired = jest.fn();
    registerAuthHooks({
      getAccessToken: () => token,
      refresh,
      onSessionExpired,
      onPasswordChangeRequired: jest.fn(),
    });

    const results = await Promise.all([1, 2, 3].map(() => unwrap(loose.GET('/api/v1/me'))));

    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(server.count('GET /api/v1/me')).toBe(6);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('ends the session when the refresh is rejected', async () => {
    installFetch({ 'GET /api/v1/me': () => problemResponse(401, 'AUTH_TOKEN_EXPIRED') });
    const onSessionExpired = jest.fn();
    registerAuthHooks({
      getAccessToken: () => 'old',
      refresh: async () => null,
      onSessionExpired,
      onPasswordChangeRequired: jest.fn(),
    });

    await expect(unwrap(loose.GET('/api/v1/me'))).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_TOKEN_EXPIRED',
    });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the refresh fails for lack of connection', async () => {
    installFetch({ 'GET /api/v1/me': () => problemResponse(401, 'AUTH_TOKEN_EXPIRED') });
    const onSessionExpired = jest.fn();
    registerAuthHooks({
      getAccessToken: () => 'old',
      refresh: async () => {
        throw new ApiError({ kind: 'network' });
      },
      onSessionExpired,
      onPasswordChangeRequired: jest.fn(),
    });

    await expect(unwrap(loose.GET('/api/v1/me'))).rejects.toMatchObject({ kind: 'network' });
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('reports AUTH_PASSWORD_CHANGE_REQUIRED without ending the session', async () => {
    installFetch({ 'GET /api/v1/me': () => problemResponse(403, 'AUTH_PASSWORD_CHANGE_REQUIRED') });
    const onSessionExpired = jest.fn();
    const onPasswordChangeRequired = jest.fn();
    registerAuthHooks({
      getAccessToken: () => 't',
      refresh: jest.fn(),
      onSessionExpired,
      onPasswordChangeRequired,
    });

    await expect(unwrap(loose.GET('/api/v1/me'))).rejects.toMatchObject({
      code: 'AUTH_PASSWORD_CHANGE_REQUIRED',
    });
    expect(onPasswordChangeRequired).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('hands an expired temporary password to the caller without ending the session', async () => {
    installFetch({
      'POST /api/v1/auth/password': () => problemResponse(403, 'AUTH_TEMPORARY_PASSWORD_EXPIRED'),
    });
    const onSessionExpired = jest.fn();
    const onPasswordChangeRequired = jest.fn();
    registerAuthHooks({
      getAccessToken: () => 't',
      refresh: jest.fn(),
      onSessionExpired,
      onPasswordChangeRequired,
    });

    await expect(
      unwrap(api.POST('/api/v1/auth/password', { body: { currentPassword: 'a', newPassword: 'b' } })),
    ).rejects.toMatchObject({ status: 403, code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED' });
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(onPasswordChangeRequired).not.toHaveBeenCalled();
  });

  it('tells the user to check their internet when the phone is offline', async () => {
    failConnections();
    signedIn();
    onlineManager.setOnline(false);

    const error = await unwrap(loose.GET('/api/v1/me')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('network');
    expect(errorMessageKey(error)).toBe('network');
  });

  it('blames the server, not the internet, when the phone is online but gets no connection', async () => {
    signedIn();
    for (const message of ['Network request failed', 'Network request timed out']) {
      failConnections(message);
      const error = (await unwrap(loose.GET('/api/v1/me')).catch((e: unknown) => e)) as ApiError;
      expect(error.kind).toBe('unreachable');
      expect(error.isConnectivity).toBe(true);
      expect(errorMessageKey(error)).toBe('server');
    }
  });

  it('gives up after the request timeout when the server never answers', async () => {
    fakeClock();
    signedIn();
    let sentAt = 0;
    let abortedAt = 0;
    globalThis.fetch = jest.fn((request: Request) => {
      sentAt = Date.now();
      return new Promise<Response>((_resolve, reject) => {
        request.signal.addEventListener('abort', () => {
          abortedAt = Date.now();
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        });
      });
    }) as unknown as typeof fetch;

    const error = (await settle(unwrap(loose.GET('/api/v1/me')).catch((e: unknown) => e))) as ApiError;

    expect(abortedAt - sentAt).toBe(20_000);
    expect(error.kind).toBe('timeout');
    expect(errorMessageKey(error)).toBe('timeout');
  });

  it('maps problem+json to ApiError with code, field errors and reference', async () => {
    installFetch({
      'GET /api/v1/me': () =>
        jsonResponse(400, {
          status: 400,
          code: 'VALIDATION_FAILED',
          detail: 'internal text the user must not see',
          reference: 'ABC-123',
          fieldErrors: [{ field: 'login', code: 'REQUIRED' }],
        }),
    });
    registerAuthHooks({
      getAccessToken: () => 't',
      refresh: jest.fn(),
      onSessionExpired: jest.fn(),
      onPasswordChangeRequired: jest.fn(),
    });

    const error = (await unwrap(loose.GET('/api/v1/me')).catch((e: unknown) => e)) as ApiError;
    expect(error).toMatchObject({
      kind: 'http',
      status: 400,
      code: 'VALIDATION_FAILED',
      reference: 'ABC-123',
      fieldErrors: [{ field: 'login', code: 'REQUIRED' }],
    });
    expect(error.message).not.toContain('internal text');
  });
});

describe('error classification', () => {
  it('reads a failed connection by whether the phone is online', () => {
    const failure = new TypeError('Network request failed');
    expect(toApiError(failure, false).kind).toBe('network');
    expect(toApiError(failure, true).kind).toBe('unreachable');
    expect(toApiError(Object.assign(new Error('Aborted'), { name: 'AbortError' }), false).kind).toBe(
      'timeout',
    );
  });

  it('treats a 5xx without problem body as a server error', () => {
    expect(apiErrorFromResponse(503, null).kind).toBe('server');
    expect(errorMessageKey(apiErrorFromResponse(503, null))).toBe('server');
  });

  it('reads remainingAttempts on invalid credentials when present', () => {
    expect(
      apiErrorFromResponse(401, { code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 3 }).remainingAttempts,
    ).toBe(3);
    expect(apiErrorFromResponse(401, { code: 'AUTH_INVALID_CREDENTIALS' }).remainingAttempts).toBeNull();
  });

  it('ignores unknown codes', () => {
    expect(apiErrorFromResponse(400, { code: 'SOMETHING_NEW' }).code).toBeNull();
  });

  it('knows the onboarding codes and gives each its own text', () => {
    const expired = apiErrorFromResponse(403, { code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED', reference: 'R' });
    expect(expired).toMatchObject({ kind: 'http', status: 403, code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED' });
    expect(errorMessageKey(expired)).toBe('code.AUTH_TEMPORARY_PASSWORD_EXPIRED');
    expect(errorMessageKey(apiErrorFromResponse(400, { code: 'AUTH_RESET_TOKEN_INVALID' }))).toBe(
      'code.AUTH_RESET_TOKEN_INVALID',
    );
  });

  it('has a text for every code in every language', () => {
    for (const language of LANGUAGES) {
      const texts = resources[language].errors.code as Record<string, string>;
      const missing = API_ERROR_CODES.filter((code) => !texts[code]?.trim());
      expect({ language, missing }).toEqual({ language, missing: [] });
    }
  });
});

describe('query retries', () => {
  it('tries a failed connection or a timeout once more, then stops', () => {
    for (const kind of ['network', 'unreachable', 'timeout'] as const) {
      expect(shouldRetry(0, new ApiError({ kind }))).toBe(true);
      expect(shouldRetry(1, new ApiError({ kind }))).toBe(false);
    }
  });

  it('retries temporary server answers twice, never client errors', () => {
    expect(shouldRetry(1, new ApiError({ kind: 'server', status: 503 }))).toBe(true);
    expect(shouldRetry(2, new ApiError({ kind: 'server', status: 503 }))).toBe(false);
    expect(shouldRetry(1, apiErrorFromResponse(429, { code: 'RATE_LIMITED' }))).toBe(true);
    expect(shouldRetry(0, apiErrorFromResponse(404, { code: 'NOT_FOUND' }))).toBe(false);
    expect(shouldRetry(0, new ApiError({ kind: 'config' }))).toBe(false);
  });

  it('shows the server error after two attempts a second apart when the backend is down', async () => {
    fakeClock();
    signedIn();
    const calledAt = failConnections();
    const client = createQueryClient();

    const error = await settle(
      client
        .fetchQuery({ queryKey: ['me'], queryFn: () => unwrap(loose.GET('/api/v1/me')) })
        .catch((e: unknown) => e),
    );

    expect(errorMessageKey(error)).toBe('server');
    expect(calledAt).toHaveLength(2);
    expect(calledAt[1]! - calledAt[0]!).toBe(1_000);
    client.clear();
  });
});
