// @vitest-environment node
import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { POST as verify } from '@/app/api/auth/mfa/verify/route';
import { GET as passwordRules, POST as password } from '@/app/api/auth/password/[action]/route';
import { POST as refreshNow } from '@/app/api/auth/session/refresh/route';
import { accessToken, browserRequest, json, setCookies, stubBackend, tokenResponse } from '@/test/bff';
import { resetRefreshStore } from './refresh';

const credentials = { login: 'FG-0001', password: 'fiberglass-dev', remember: true };

beforeEach(() => {
  resetRefreshStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/auth/login', () => {
  it('keeps the tokens in HttpOnly cookies and tells the page only what comes next', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/login': () => json(200, tokenResponse()),
      'GET /api/v1/me': () => json(200, { timeZone: 'Europe/Berlin' }),
    });
    const response = await login(browserRequest('/api/auth/login', { body: credentials }));
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ mustChangePassword: false, mfaSetupRequired: false, language: 'de' });
    expect(body).not.toContain('refresh-2');

    const login0 = calls[0]!;
    expect(login0.body).toMatchObject({ login: 'FG-0001', password: 'fiberglass-dev', clientType: 'WEB' });
    const deviceId = (login0.body as { deviceId: string }).deviceId;
    expect(deviceId).toMatch(/^[0-9a-f-]{36}$/);

    const cookies = setCookies(response);
    expect(cookies.get('fg_rt')).toMatchObject({
      value: 'refresh-2',
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
    });
    expect(cookies.get('fg_rt')?.maxAge).toBeGreaterThan(0);
    expect(cookies.get('fg_at')?.httpOnly).toBe(true);
    expect(cookies.get('fg_dev')?.value).toBe(deviceId);
    expect(cookies.get('fg_tz')?.value).toBe('Europe/Berlin');
  });

  it('starts the code step without showing the challenge to the browser', async () => {
    stubBackend({
      'POST /api/v1/auth/login': () =>
        json(403, {
          code: 'AUTH_MFA_REQUIRED',
          mfaChallengeToken: 'challenge-secret',
          mfaChallengeExpiresAt: new Date(Date.now() + 300_000).toISOString(),
        }),
    });
    const response = await login(
      browserRequest('/api/auth/login', { body: { ...credentials, remember: false } }),
    );
    expect(response.status).toBe(403);
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ code: 'AUTH_MFA_REQUIRED' });
    expect(body).not.toContain('challenge-secret');
    const cookies = setCookies(response);
    expect(cookies.get('fg_mfa')).toMatchObject({
      value: 's.challenge-secret',
      httpOnly: true,
      sameSite: 'strict',
    });
    expect(cookies.get('fg_mfa')?.maxAge).toBeLessThanOrEqual(300);
    expect(cookies.has('fg_rt')).toBe(false);
    expect(cookies.has('fg_dev')).toBe(true);
  });

  it('passes on the remaining attempts but not the backend detail', async () => {
    stubBackend({
      'POST /api/v1/auth/login': () =>
        json(401, {
          code: 'AUTH_INVALID_CREDENTIALS',
          remainingAttempts: 2,
          detail: 'user FG-0001 bad password',
        }),
    });
    const response = await login(browserRequest('/api/auth/login', { body: credentials }));
    expect(response.status).toBe(401);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 2 });
    expect(body).not.toHaveProperty('detail');
  });

  it('refuses requests from other sites and bodies it cannot use', async () => {
    const calls = stubBackend({});
    const crossSite = browserRequest('/api/auth/login', {
      body: credentials,
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    });
    expect((await login(crossSite)).status).toBe(403);
    const empty = await login(browserRequest('/api/auth/login', { body: { login: '', password: '' } }));
    expect(empty.status).toBe(400);
    expect(await empty.json()).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(calls).toHaveLength(0);
  });

  it('reports an unreachable backend as unavailable', async () => {
    stubBackend({
      'POST /api/v1/auth/login': () => {
        throw new TypeError('fetch failed');
      },
    });
    const response = await login(browserRequest('/api/auth/login', { body: credentials }));
    expect(response.status).toBe(503);
  });
});

describe('POST /api/auth/mfa/verify', () => {
  const challenge = { fg_mfa: 'p.challenge-secret', fg_dev: 'dev-1' };

  it('sends the code with the challenge from the cookie and stores the session', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/mfa/verify': () => json(200, tokenResponse({ mfaSetupRequired: false })),
      'GET /api/v1/me': () => json(200, { timeZone: 'Europe/Berlin' }),
    });
    const response = await verify(
      browserRequest('/api/auth/mfa/verify', { body: { code: '492 039' }, cookies: challenge }),
    );
    expect(response.status).toBe(200);
    expect(calls[0]?.body).toEqual({ challengeToken: 'challenge-secret', code: '492039' });
    const cookies = setCookies(response);
    expect(cookies.get('fg_rt')?.value).toBe('refresh-2');
    expect(cookies.get('fg_rt')?.maxAge).toBeGreaterThan(0);
    expect(cookies.get('fg_mfa')).toMatchObject({ value: '', maxAge: 0 });
  });

  it('starts over without a challenge', async () => {
    const calls = stubBackend({});
    const response = await verify(browserRequest('/api/auth/mfa/verify', { body: { code: '492039' } }));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'AUTH_MFA_INVALID', remainingAttempts: 0 });
    expect(calls).toHaveLength(0);
  });

  it('keeps the challenge while attempts remain and drops it when none do', async () => {
    stubBackend({
      'POST /api/v1/auth/mfa/verify': [
        () => json(401, { code: 'AUTH_MFA_INVALID', remainingAttempts: 2 }),
        () => json(401, { code: 'AUTH_MFA_INVALID', remainingAttempts: 0 }),
      ],
    });
    const first = await verify(
      browserRequest('/api/auth/mfa/verify', { body: { code: '111111' }, cookies: challenge }),
    );
    expect(await first.json()).toMatchObject({ remainingAttempts: 2 });
    expect(setCookies(first).has('fg_mfa')).toBe(false);
    const last = await verify(
      browserRequest('/api/auth/mfa/verify', { body: { code: '222222' }, cookies: challenge }),
    );
    expect(setCookies(last).get('fg_mfa')).toMatchObject({ value: '', maxAge: 0 });
  });

  it('checks the code format before asking the backend', async () => {
    const calls = stubBackend({});
    const response = await verify(
      browserRequest('/api/auth/mfa/verify', { body: { code: '12ab56' }, cookies: challenge }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ fieldErrors: [{ field: 'code', code: 'INVALID' }] });
    expect(calls).toHaveLength(0);
  });
});

describe('POST /api/auth/session/refresh', () => {
  const session = { fg_at: accessToken(600), fg_rt: 'refresh-1', fg_dev: 'dev-1', fg_s: 'p' };

  it('exchanges the tokens even while the access token is still fresh', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/refresh': () => json(200, tokenResponse()),
      'GET /api/v1/me': () => json(200, { timeZone: 'Europe/Berlin' }),
    });
    const response = await refreshNow(
      browserRequest('/api/auth/session/refresh', { method: 'POST', cookies: session }),
    );
    expect(response.status).toBe(204);
    expect(calls.map((call) => call.path)).toEqual(['/api/v1/auth/refresh', '/api/v1/me']);
    expect(setCookies(response).get('fg_rt')?.value).toBe('refresh-2');
  });

  it('remembers the time zone once two-step setup lifts the restriction', async () => {
    // The sign-in itself skipped it: a session that must set up two-step sign-in cannot read its profile.
    stubBackend({
      'POST /api/v1/auth/login': () => json(200, tokenResponse({ mfaSetupRequired: true })),
    });
    const signedIn = await login(browserRequest('/api/auth/login', { body: credentials }));
    expect(setCookies(signedIn).has('fg_tz')).toBe(false);

    stubBackend({
      'POST /api/v1/auth/refresh': () => json(200, tokenResponse()),
      'GET /api/v1/me': () => json(200, { timeZone: 'Europe/Berlin' }),
    });
    const refreshed = await refreshNow(
      browserRequest('/api/auth/session/refresh', { method: 'POST', cookies: session }),
    );
    expect(setCookies(refreshed).get('fg_tz')).toMatchObject({
      value: 'Europe/Berlin',
      httpOnly: true,
      sameSite: 'strict',
    });
  });

  it('clears the cookies when the session has ended', async () => {
    stubBackend({ 'POST /api/v1/auth/refresh': () => json(401, { code: 'AUTH_REFRESH_INVALID' }) });
    const response = await refreshNow(
      browserRequest('/api/auth/session/refresh', { method: 'POST', cookies: session }),
    );
    expect(response.status).toBe(401);
    expect(setCookies(response).get('fg_rt')).toMatchObject({ value: '', maxAge: 0 });
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the cookies even when the backend cannot be reached', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/logout': () => {
        throw new TypeError('fetch failed');
      },
    });
    const response = await logout(
      browserRequest('/api/auth/logout', {
        method: 'POST',
        cookies: { fg_rt: 'refresh-1', fg_at: 'a', fg_s: 'p' },
      }),
    );
    expect(response.status).toBe(204);
    expect(calls[0]?.body).toEqual({ refreshToken: 'refresh-1' });
    const cookies = setCookies(response);
    expect(cookies.get('fg_rt')).toMatchObject({ value: '', maxAge: 0 });
    expect(cookies.get('fg_s')).toMatchObject({ value: '', maxAge: 0 });
  });
});

describe('POST /api/auth/password/[action]', () => {
  const action = (name: string) => ({ params: Promise.resolve({ action: name }) });

  it('asks for a reset link without a session and answers like the backend', async () => {
    const calls = stubBackend({
      'POST /api/v1/auth/password/forgot': () => new Response(null, { status: 202 }),
    });
    const response = await password(
      browserRequest('/api/auth/password/forgot', {
        body: { login: ' FG-0042 ', language: 'de' },
        headers: { 'x-forwarded-for': '203.0.113.7' },
      }),
      action('forgot'),
    );
    expect(response.status).toBe(202);
    expect(calls[0]?.body).toEqual({ login: 'FG-0042', language: 'de' });
    expect(calls[0]?.headers.get('authorization')).toBeNull();
    expect(calls[0]?.headers.get('x-forwarded-for')).toBe('203.0.113.7');
  });

  it('passes the link details through uncached', async () => {
    const info = {
      displayName: 'Arben',
      login: 'FG-0042',
      purpose: 'PASSWORD_RESET',
      expiresAt: '2026-12-10T12:00:00Z',
    };
    const calls = stubBackend({ 'POST /api/v1/auth/password/token-info': () => json(200, info) });
    const response = await password(
      browserRequest('/api/auth/password/token-info', { body: { token: 'tok-1' } }),
      action('token-info'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(info);
    expect(calls[0]?.body).toEqual({ token: 'tok-1' });
  });

  it('forwards a spent link without the backend detail', async () => {
    stubBackend({
      'POST /api/v1/auth/password/reset': () =>
        json(400, { status: 400, code: 'AUTH_RESET_TOKEN_INVALID', detail: 'token 1234 expired' }),
    });
    const response = await password(
      browserRequest('/api/auth/password/reset', { body: { token: 'tok-1', newPassword: 'a-new-password' } }),
      action('reset'),
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: 'AUTH_RESET_TOKEN_INVALID' });
    expect(body).not.toHaveProperty('detail');
  });

  it('keeps the wait of a rate limit', async () => {
    stubBackend({
      'POST /api/v1/auth/password/forgot': () =>
        json(429, { status: 429, code: 'RATE_LIMITED' }, { 'retry-after': '120' }),
    });
    const response = await password(
      browserRequest('/api/auth/password/forgot', { body: { login: 'FG-0042', language: 'en' } }),
      action('forgot'),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('120');
  });

  it('reads the password rules without a session, uncached', async () => {
    const policy = { minLength: 10, maxLength: 64, resetLinkValidMinutes: 60 };
    const calls = stubBackend({ 'GET /api/v1/auth/password/policy': () => json(200, policy) });
    const response = await passwordRules(
      browserRequest('/api/auth/password/policy', { method: 'GET' }),
      action('policy'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(policy);
    expect(calls[0]?.headers.get('authorization')).toBeNull();
  });

  it('reads nothing else without a session', async () => {
    const calls = stubBackend({});
    const response = await passwordRules(
      browserRequest('/api/auth/password/token-info', { method: 'GET' }),
      action('token-info'),
    );
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('refuses other sites, unknown actions and bodies it cannot use', async () => {
    const calls = stubBackend({});
    const crossSite = browserRequest('/api/auth/password/reset', {
      body: { token: 't', newPassword: 'a-new-password' },
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    });
    expect((await password(crossSite, action('reset'))).status).toBe(403);
    const unknown = browserRequest('/api/auth/password/change', { body: {} });
    expect((await password(unknown, action('change'))).status).toBe(404);
    const short = await password(
      browserRequest('/api/auth/password/reset', { body: { token: 't', newPassword: 'short' } }),
      action('reset'),
    );
    expect(short.status).toBe(400);
    expect(await short.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'newPassword', code: 'TOO_SHORT' }],
    });
    expect(calls).toHaveLength(0);
  });
});
