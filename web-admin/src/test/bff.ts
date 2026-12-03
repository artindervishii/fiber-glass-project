import { NextRequest } from 'next/server';

/** Test helpers for the dashboard server: requests from this dashboard's own pages and a stubbed backend. */

export const ORIGIN = 'http://localhost:3000';
export const BACKEND = 'http://backend.test';

/** An unsigned JWT with the given expiry (the BFF only reads `exp`; the backend verifies). */
export function accessToken(expiresInSeconds: number, nowMs = Date.now()): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode({ sub: 'u-1', exp: Math.floor(nowMs / 1000) + expiresInSeconds })}.sig`;
}

export function tokenResponse(overrides: Record<string, unknown> = {}) {
  return {
    accessToken: accessToken(900),
    accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
    refreshToken: 'refresh-2',
    refreshTokenExpiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
    mustChangePassword: false,
    mfaSetupRequired: false,
    user: { id: 'u-1', employeeId: 'e-1', displayName: 'Sabine Krüger', language: 'de' },
    ...overrides,
  };
}

export function browserRequest(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const headers = new Headers({ host: 'localhost:3000', origin: ORIGIN, 'sec-fetch-site': 'same-origin' });
  if (init.body !== undefined) headers.set('content-type', 'application/json');
  if (init.cookies) {
    headers.set(
      'cookie',
      Object.entries(init.cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    );
  }
  for (const [name, value] of Object.entries(init.headers ?? {})) headers.set(name, value);
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

export interface BackendCall {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

type Handler = (call: BackendCall) => Response | Promise<Response>;

/** Routes backend calls (`METHOD /path`) to handlers and records them. Unknown calls fail the test. */
export function stubBackend(routes: Record<string, Handler | Handler[]>): BackendCall[] {
  const calls: BackendCall[] = [];
  vi.stubEnv('BACKEND_URL', BACKEND);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = new URL(input);
      const text = typeof init.body === 'string' ? init.body : undefined;
      const call: BackendCall = {
        method: init.method ?? 'GET',
        path: `${url.pathname}${url.search}`,
        headers: new Headers(init.headers),
        body: text ? JSON.parse(text) : init.body ? 'binary' : undefined,
      };
      calls.push(call);
      const route = routes[`${call.method} ${url.pathname}`];
      const handler = Array.isArray(route) ? route.shift() : route;
      if (!handler) throw new Error(`Unexpected backend call ${call.method} ${call.path}`);
      return handler(call);
    }),
  );
  return calls;
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  const type = status >= 400 ? 'application/problem+json' : 'application/json';
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': type, ...headers } });
}

export interface SetCookie {
  value: string;
  maxAge?: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: string;
  path?: string;
}

/** The Set-Cookie headers of a response, by cookie name. */
export function setCookies(response: Response): Map<string, SetCookie> {
  const result = new Map<string, SetCookie>();
  for (const header of response.headers.getSetCookie()) {
    const [pair, ...attributes] = header.split(';').map((part) => part.trim());
    const [name, ...value] = pair!.split('=');
    const attr = (key: string) =>
      attributes.find((a) => a.toLowerCase().startsWith(`${key.toLowerCase()}=`))?.split('=')[1];
    const flag = (key: string) => attributes.some((a) => a.toLowerCase() === key.toLowerCase());
    const maxAge = attr('Max-Age');
    result.set(name!, {
      value: decodeURIComponent(value.join('=')),
      maxAge: maxAge === undefined ? undefined : Number(maxAge),
      httpOnly: flag('HttpOnly'),
      secure: flag('Secure'),
      sameSite: attr('SameSite')?.toLowerCase(),
      path: attr('Path'),
    });
  }
  return result;
}
