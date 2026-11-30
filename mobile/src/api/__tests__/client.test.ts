import { api, registerAuthHooks, unwrap } from '../client';
import { ApiError, apiErrorFromResponse, errorMessageKey } from '../errors';
import { shouldRetry } from '../queryClient';
import { installFetch, jsonResponse, problemResponse } from './testServer';

jest.mock('../config', () => ({
  ...jest.requireActual('../config'),
  getApiBaseUrl: () => 'http://api.test',
  MOCKS_ENABLED: false,
}));

// The fallback schema only types the auth endpoints; tests call a self-service path untyped.
type LooseClient = {
  GET: (path: string, init?: object) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
};
const loose = api as unknown as LooseClient;

afterEach(() => registerAuthHooks(null));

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

  it('classifies a failed fetch as a network error', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    registerAuthHooks({
      getAccessToken: () => 't',
      refresh: jest.fn(),
      onSessionExpired: jest.fn(),
      onPasswordChangeRequired: jest.fn(),
    });

    const error = await unwrap(loose.GET('/api/v1/me')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('network');
    expect(errorMessageKey(error)).toBe('network');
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
});

describe('query retries', () => {
  it('retries connectivity and server problems, never client errors', () => {
    expect(shouldRetry(0, new ApiError({ kind: 'network' }))).toBe(true);
    expect(shouldRetry(0, new ApiError({ kind: 'server', status: 503 }))).toBe(true);
    expect(shouldRetry(2, new ApiError({ kind: 'network' }))).toBe(false);
    expect(shouldRetry(0, apiErrorFromResponse(404, { code: 'NOT_FOUND' }))).toBe(false);
    expect(shouldRetry(0, apiErrorFromResponse(429, { code: 'RATE_LIMITED' }))).toBe(true);
  });
});
