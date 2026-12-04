// @vitest-environment node
import { accessToken, browserRequest, json, setCookies, stubBackend, tokenResponse } from '@/test/bff';
import { forwardedFor } from './backend';
import {
  clearMfaChallengeCookie,
  cookieContext,
  cookieNames,
  type CookieOptions,
  readMfaChallengeCookie,
  readSessionCookies,
  writeMfaChallengeCookie,
  writeSessionCookies,
} from './cookies';
import { contentSecurityPolicy, tileOrigin } from './csp';
import { isSameOriginRequest } from './csrf';
import { browserDeviceName } from './device';
import { backendPath, forwardToBackend } from './forward';
import { accessTokenExpiry, expiresWithin } from './jwt';
import { bffProblem, readJsonBody, sanitizeProblem } from './problem';
import { refreshSession, resetRefreshStore } from './refresh';
import { resolveSession } from './session';

/** A cookie jar that keeps what was written, for the cookie helpers. */
function memoryJar() {
  const values = new Map<string, { value: string; options?: CookieOptions }>();
  return {
    values,
    set: (name: string, value: string, options?: CookieOptions) => values.set(name, { value, options }),
    delete: (name: string) => values.delete(name),
    get: (name: string) => {
      const entry = values.get(name);
      return entry ? { value: entry.value } : undefined;
    },
  };
}

const local = { secure: false };
const now = Date.parse('2026-12-03T09:00:00Z');

beforeEach(() => {
  resetRefreshStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('cookies', () => {
  it('are Secure everywhere except plain localhost, behind a proxy too', () => {
    expect(cookieContext(new Headers({ host: 'localhost:3000' }))).toEqual({ secure: false });
    expect(cookieContext(new Headers({ host: 'admin.localhost:3000' }))).toEqual({ secure: false });
    expect(cookieContext(new Headers({ host: '[::1]:3000' }))).toEqual({ secure: false });
    expect(cookieContext(new Headers({ host: 'admin.example.com' }))).toEqual({ secure: true });
    expect(
      cookieContext(new Headers({ host: 'localhost:3000', 'x-forwarded-host': 'admin.example.com' })),
    ).toEqual({ secure: true });
  });

  it('use the __Host- prefix in production over HTTPS', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(cookieNames({ secure: true }).refresh).toBe('__Host-fg_rt');
    expect(cookieNames({ secure: false }).refresh).toBe('fg_rt');
    vi.stubEnv('NODE_ENV', 'development');
    expect(cookieNames({ secure: true }).mfaChallenge).toBe('fg_mfa');
  });

  it('keep a remembered session until the refresh token expires, otherwise end with the browser', () => {
    const tokens = {
      accessToken: 'a',
      refreshToken: 'r',
      refreshTokenExpiresAt: new Date(now + 3600_000).toISOString(),
    };
    const remembered = memoryJar();
    writeSessionCookies(remembered, { secure: true }, tokens, true, now);
    expect(remembered.values.get('fg_rt')?.options).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 3600,
    });
    expect(readSessionCookies(remembered, { secure: true })).toMatchObject({
      accessToken: 'a',
      refreshToken: 'r',
      persistent: true,
      hadSession: true,
    });

    const browserOnly = memoryJar();
    writeSessionCookies(browserOnly, local, tokens, false, now);
    expect(browserOnly.values.get('fg_at')?.options?.maxAge).toBeUndefined();
    expect(readSessionCookies(browserOnly, local).persistent).toBe(false);
    expect(readSessionCookies(memoryJar(), local).hadSession).toBe(false);
  });

  it('keep the inactivity window the refresh token was issued with for the browser, and read older markers', () => {
    const tokens = {
      accessToken: 'a',
      refreshToken: 'r',
      refreshTokenExpiresAt: new Date(now + 30 * 60_000 - 1500).toISOString(),
    };
    const jar = memoryJar();
    writeSessionCookies(jar, local, tokens, false, now);
    expect(jar.values.get('fg_s')?.value).toBe('s.30');
    expect(jar.values.get('fg_s')?.options).toMatchObject({ httpOnly: true, sameSite: 'strict' });
    expect(readSessionCookies(jar, local)).toMatchObject({
      persistent: false,
      hadSession: true,
      idleMinutes: 30,
    });

    writeSessionCookies(
      jar,
      local,
      { ...tokens, refreshTokenExpiresAt: new Date(now + 720 * 60_000).toISOString() },
      true,
      now,
    );
    expect(readSessionCookies(jar, local)).toMatchObject({ persistent: true, idleMinutes: 720 });

    jar.set('fg_s', 'p');
    expect(readSessionCookies(jar, local)).toMatchObject({ persistent: true, hadSession: true });
    expect(readSessionCookies(jar, local).idleMinutes).toBeUndefined();
    jar.set('fg_s', 'p.abc');
    expect(readSessionCookies(jar, local).hadSession).toBe(false);
  });

  it('hold the two-step challenge for ten minutes at most and read only what they wrote', () => {
    const jar = memoryJar();
    writeMfaChallengeCookie(
      jar,
      local,
      { token: 'challenge.with.dots', persistent: true, expiresAt: new Date(now + 3600_000).toISOString() },
      now,
    );
    expect(jar.values.get('fg_mfa')?.options).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      maxAge: 600,
    });
    expect(readMfaChallengeCookie(jar, local)).toEqual({ token: 'challenge.with.dots', persistent: true });

    writeMfaChallengeCookie(
      jar,
      local,
      { token: 't', persistent: false, expiresAt: new Date(now + 90_000).toISOString() },
      now,
    );
    expect(jar.values.get('fg_mfa')?.options?.maxAge).toBe(90);
    expect(readMfaChallengeCookie(jar, local)).toEqual({ token: 't', persistent: false });

    jar.set('fg_mfa', 'garbage');
    expect(readMfaChallengeCookie(jar, local)).toBeUndefined();
    clearMfaChallengeCookie(jar, local);
    expect(jar.values.get('fg_mfa')).toMatchObject({ value: '', options: { maxAge: 0 } });
  });
});

describe('CSRF check', () => {
  const headers = (values: Record<string, string>) => new Headers({ host: 'admin.example.com', ...values });

  it('accepts only requests from this dashboard', () => {
    expect(isSameOriginRequest(headers({ origin: 'https://admin.example.com' }))).toBe(true);
    expect(isSameOriginRequest(headers({ origin: 'https://evil.example' }))).toBe(false);
    expect(isSameOriginRequest(headers({}))).toBe(false);
    expect(isSameOriginRequest(headers({ origin: 'null' }))).toBe(false);
    expect(
      isSameOriginRequest(headers({ origin: 'https://admin.example.com', 'sec-fetch-site': 'same-site' })),
    ).toBe(false);
  });

  it('uses the configured public origin when there is one', () => {
    vi.stubEnv('APP_ORIGIN', 'https://admin.fiberglass.example/');
    expect(isSameOriginRequest(headers({ origin: 'https://admin.fiberglass.example' }))).toBe(true);
    expect(isSameOriginRequest(headers({ origin: 'https://admin.example.com' }))).toBe(false);
  });
});

describe('backendPath', () => {
  it('forwards only /api/v1 paths without traversal', () => {
    expect(backendPath(['api', 'v1', 'employees'])).toBe('/api/v1/employees');
    expect(backendPath(['api', 'v1', 'employees', 'Krüger Sabine'])).toBe(
      '/api/v1/employees/Kr%C3%BCger%20Sabine',
    );
    expect(backendPath(['api', 'v1'])).toBeUndefined();
    expect(backendPath(['api', 'v2', 'employees'])).toBeUndefined();
    expect(backendPath(['actuator', 'health', 'x'])).toBeUndefined();
    expect(backendPath(['api', 'v1', '..', 'admin'])).toBeUndefined();
    expect(backendPath(['api', 'v1', 'a/b'])).toBeUndefined();
    expect(backendPath(['api', 'v1', 'a\\b'])).toBeUndefined();
  });

  it('keeps the token endpoints to the sign-in routes', () => {
    for (const blocked of ['login', 'refresh', 'logout']) {
      expect(backendPath(['api', 'v1', 'auth', blocked])).toBeUndefined();
    }
    expect(backendPath(['api', 'v1', 'auth', 'mfa', 'verify'])).toBeUndefined();
    expect(backendPath(['api', 'v1', 'auth', 'mfa', 'setup'])).toBe('/api/v1/auth/mfa/setup');
    expect(backendPath(['api', 'v1', 'auth', 'password'])).toBe('/api/v1/auth/password');
  });
});

describe('access token expiry', () => {
  it('is read from the token without verifying it', () => {
    const token = accessToken(120, now);
    expect(accessTokenExpiry(token)).toBe(now / 1000 + 120);
    expect(expiresWithin(token, 30, now)).toBe(false);
    expect(expiresWithin(token, 120, now)).toBe(true);
    expect(expiresWithin('not-a-jwt', 30, now)).toBe(true);
    expect(expiresWithin('a.bm90IGpzb24.c', 30, now)).toBe(true);
  });
});

describe('problems', () => {
  it('pass on only the documented fields of a backend problem', () => {
    const problem = sanitizeProblem(
      {
        type: 'about:blank',
        title: 'Unauthorized',
        code: 'AUTH_INVALID_CREDENTIALS',
        detail: 'Bad credentials for sabine.krueger@example.com',
        reference: 'ref-1',
        remainingAttempts: 2,
        stackTrace: 'at com.fiberglassaa…',
        fieldErrors: [{ field: 'login', code: 'REQUIRED' }, { nope: true }],
      },
      401,
    );
    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Unauthorized',
      status: 401,
      code: 'AUTH_INVALID_CREDENTIALS',
      reference: 'ref-1',
      remainingAttempts: 2,
      fieldErrors: [{ field: 'login', code: 'REQUIRED' }],
    });
    expect(sanitizeProblem('<html>', 502)).toMatchObject({ status: 502, code: 'INTERNAL_ERROR' });
  });

  it('answer the BFF problems in the backend shape with a reference', async () => {
    const response = bffProblem(401, 'AUTH_MFA_INVALID', { remainingAttempts: 0 });
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      status: 401,
      code: 'AUTH_MFA_INVALID',
      remainingAttempts: 0,
      fieldErrors: [],
    });
    expect(body.reference).toMatch(/^[0-9a-f]{16}$/);
  });

  it('read JSON bodies and nothing else', async () => {
    expect(await readJsonBody(json(400, { code: 'X' }))).toEqual({ code: 'X' });
    expect(
      await readJsonBody(new Response('oops', { headers: { 'content-type': 'text/plain' } })),
    ).toBeUndefined();
    expect(
      await readJsonBody(new Response('{', { headers: { 'content-type': 'application/json' } })),
    ).toBeUndefined();
  });
});

describe('browser details', () => {
  it('names the device without versions and passes the forwarding chain on whole', () => {
    expect(
      browserDeviceName(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36',
      ),
    ).toBe('Web dashboard · Chrome on Windows');
    expect(browserDeviceName(null)).toBe('Web dashboard · Browser');
    expect(forwardedFor(new Headers({ 'x-forwarded-for': '203.0.113.7,10.0.0.1 , ' }))).toBe(
      '203.0.113.7, 10.0.0.1',
    );
    expect(forwardedFor(new Headers({ 'x-real-ip': '198.51.100.4' }))).toBeUndefined();
    expect(forwardedFor(new Headers())).toBeUndefined();
  });

  it('allows map tiles only from an https origin', () => {
    expect(tileOrigin('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(
      'https://*.tile.openstreetmap.org',
    );
    expect(tileOrigin('http://tiles.example/{z}/{x}/{y}.png')).toBeUndefined();
    const csp = contentSecurityPolicy('abc', {
      development: false,
      tiles: 'https://*.tile.openstreetmap.org',
    });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data: blob: https://*.tile.openstreetmap.org");
    expect(csp).not.toContain('unsafe-eval');
  });
});

describe('refreshSession', () => {
  it('refreshes once for concurrent requests and reuses the answer for late ones', async () => {
    const calls = stubBackend({ 'POST /api/v1/auth/refresh': () => json(200, tokenResponse()) });
    const [a, b] = await Promise.all([
      refreshSession('refresh-1', 'dev-1'),
      refreshSession('refresh-1', 'dev-1'),
    ]);
    const late = await refreshSession('refresh-1', 'dev-1');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({ refreshToken: 'refresh-1', deviceId: 'dev-1' });
    expect(a).toEqual(b);
    expect(late).toEqual(a);
  });

  it('tells a refused token apart from an unreachable backend, and retries only the latter', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/refresh': [
        () => json(503, { code: 'INTERNAL_ERROR' }),
        () => json(401, { code: 'AUTH_REFRESH_INVALID', reference: 'r-1' }),
      ],
    });
    expect(await refreshSession('refresh-1', 'dev-1')).toEqual({ kind: 'unavailable' });
    expect(await refreshSession('refresh-1', 'dev-1')).toEqual({
      kind: 'invalid',
      code: 'AUTH_REFRESH_INVALID',
    });
    expect(calls).toHaveLength(2);
  });
});

describe('resolveSession', () => {
  const cookies = (values: Record<string, string>) => ({
    get: (name: string) => (name in values ? { value: values[name]! } : undefined),
  });

  it('tells "never signed in" from "had a session"', async () => {
    expect(await resolveSession(cookies({}), local)).toEqual({ kind: 'signed-out', hadSession: false });
    expect(await resolveSession(cookies({ fg_s: 'p' }), local)).toEqual({
      kind: 'signed-out',
      hadSession: true,
    });
  });

  it('uses a fresh access token as it is and refreshes one about to expire', async () => {
    const calls = stubBackend({ 'POST /api/v1/auth/refresh': () => json(200, tokenResponse()) });
    const fresh = accessToken(600);
    expect(
      await resolveSession(cookies({ fg_at: fresh, fg_rt: 'refresh-1', fg_dev: 'dev-1', fg_s: 'p' }), local),
    ).toEqual({ kind: 'active', accessToken: fresh, persistent: true });
    expect(calls).toHaveLength(0);

    const state = await resolveSession(
      cookies({ fg_at: accessToken(10), fg_rt: 'refresh-1', fg_dev: 'dev-1', fg_s: 's' }),
      local,
    );
    expect(state).toMatchObject({
      kind: 'active',
      persistent: false,
      refreshed: { refreshToken: 'refresh-2' },
    });
    expect(calls).toHaveLength(1);
  });
});

describe('forwardToBackend', () => {
  const session = { fg_at: accessToken(600), fg_rt: 'refresh-1', fg_dev: 'dev-1', fg_s: 'p' };

  it('adds the bearer token and passes on only the allowed headers both ways', async () => {
    const calls = stubBackend({
      'GET /api/v1/employees': () =>
        json(200, { items: [] }, { 'set-cookie': 'backend=1', 'x-internal': 'secret', etag: '"v3"' }),
    });
    const response = await forwardToBackend(
      browserRequest('/api/backend/api/v1/employees?page=1', {
        cookies: session,
        headers: { 'accept-language': 'de', 'x-forwarded-for': '203.0.113.7, 10.0.0.2' },
      }),
      ['api', 'v1', 'employees'],
    );
    expect(response.status).toBe(200);
    expect(calls[0]?.path).toBe('/api/v1/employees?page=1');
    expect(calls[0]?.headers.get('authorization')).toBe(`Bearer ${session.fg_at}`);
    expect(calls[0]?.headers.get('accept-language')).toBe('de');
    expect(calls[0]?.headers.get('cookie')).toBeNull();
    expect(calls[0]?.headers.get('x-forwarded-for')).toBe('203.0.113.7, 10.0.0.2');
    expect(response.headers.get('etag')).toBe('"v3"');
    expect(response.headers.get('x-internal')).toBeNull();
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses changes from other sites and paths it does not forward', async () => {
    stubBackend({});
    const crossSite = browserRequest('/api/backend/api/v1/employees', {
      body: {},
      cookies: session,
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    });
    expect((await forwardToBackend(crossSite, ['api', 'v1', 'employees'])).status).toBe(403);
    const login = browserRequest('/api/backend/api/v1/auth/login', { body: {}, cookies: session });
    expect((await forwardToBackend(login, ['api', 'v1', 'auth', 'login'])).status).toBe(404);
  });

  it('refreshes and retries once when the backend says the token expired', async () => {
    const renewed = tokenResponse();
    const calls = stubBackend({
      'GET /api/v1/me': [() => json(401, { code: 'AUTH_TOKEN_EXPIRED' }), () => json(200, { id: 'e-1' })],
      'POST /api/v1/auth/refresh': () => json(200, renewed),
    });
    const response = await forwardToBackend(browserRequest('/api/backend/api/v1/me', { cookies: session }), [
      'api',
      'v1',
      'me',
    ]);
    expect(response.status).toBe(200);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'GET /api/v1/me',
      'POST /api/v1/auth/refresh',
      'GET /api/v1/me',
    ]);
    expect(calls[2]?.headers.get('authorization')).toBe(`Bearer ${renewed.accessToken}`);
    const cookies = setCookies(response);
    expect(cookies.get('fg_rt')).toMatchObject({ value: 'refresh-2', httpOnly: true, sameSite: 'strict' });
  });

  it('ends the session when the refresh token is refused', async () => {
    stubBackend({ 'POST /api/v1/auth/refresh': () => json(401, { code: 'AUTH_REFRESH_INVALID' }) });
    const response = await forwardToBackend(
      browserRequest('/api/backend/api/v1/me', { cookies: { ...session, fg_at: accessToken(5) } }),
      ['api', 'v1', 'me'],
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'AUTH_REFRESH_INVALID' });
    const cookies = setCookies(response);
    expect(cookies.get('fg_rt')).toMatchObject({ value: '', maxAge: 0 });
    expect(cookies.get('fg_at')).toMatchObject({ value: '', maxAge: 0 });
  });

  it('says the backend is unavailable instead of signing the user out', async () => {
    stubBackend({
      'GET /api/v1/me': () => {
        throw new TypeError('fetch failed');
      },
    });
    const response = await forwardToBackend(browserRequest('/api/backend/api/v1/me', { cookies: session }), [
      'api',
      'v1',
      'me',
    ]);
    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
