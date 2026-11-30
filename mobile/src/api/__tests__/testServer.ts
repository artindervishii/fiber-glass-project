/** Minimal fetch stand-in for tests: route handlers by "METHOD /path". */
export type RouteHandler = (request: Request) => Response | Promise<Response>;

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

export function problemResponse(status: number, code: string, reference = 'REF-1'): Response {
  return jsonResponse(status, { type: 'about:blank', title: code, status, code, reference, fieldErrors: [] });
}

export function installFetch(routes: Record<string, RouteHandler>) {
  const calls: Request[] = [];
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    calls.push(request.clone());
    const key = `${request.method} ${new URL(request.url).pathname}`;
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request ${key}`);
    return handler(request);
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return {
    calls,
    fetchMock,
    count: (key: string) => calls.filter((c) => `${c.method} ${new URL(c.url).pathname}` === key).length,
  };
}

/** A JWT-shaped token with the given lifetime, so expiry logic works like with the real backend. */
export function fakeJwt(lifetimeSeconds = 900, subject = 'user-1'): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: subject, iat: now, exp: now + lifetimeSeconds })}.signature`;
}

export function authResponse(
  overrides: Partial<{ accessToken: string; refreshToken: string; mustChangePassword: boolean }> = {},
) {
  return {
    accessToken: overrides.accessToken ?? fakeJwt(),
    accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
    refreshToken: overrides.refreshToken ?? 'refresh-2',
    refreshTokenExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    mustChangePassword: overrides.mustChangePassword ?? false,
    user: { id: 'user-1', employeeId: 'emp-1', displayName: 'Arben Krasniqi', language: 'en' },
  };
}
