import { NextResponse, type NextRequest } from 'next/server';
import { BackendUnavailableError, backendFetch, forwardedFor } from './backend';
import { clearSessionCookies, cookieContext, writeSessionCookies } from './cookies';
import { isSafeMethod, isSameOriginRequest } from './csrf';
import { bffLog } from './log';
import { bffProblem, readJsonBody } from './problem';
import { resolveSession, type SessionState } from './session';

/** Largest request body the proxy buffers (documents are limited to 10 MB by the backend). */
const MAX_BODY_BYTES = 16 * 1024 * 1024;

/** Token endpoints are handled by /api/auth/*; the browser has no tokens to send to them. */
const BLOCKED_PATHS = new Set([
  'api/v1/auth/login',
  'api/v1/auth/refresh',
  'api/v1/auth/logout',
  'api/v1/auth/mfa/verify',
]);

const REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'if-match', 'if-none-match'];
const RESPONSE_HEADERS = [
  'content-type',
  'content-disposition',
  'content-length',
  'cache-control',
  'etag',
  'last-modified',
  'retry-after',
];

/** Only /api/v1/... paths, no traversal or encoded separators. */
export function backendPath(segments: string[]): string | undefined {
  if (segments.length < 3 || segments[0] !== 'api' || segments[1] !== 'v1') return undefined;
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..' || /[/\\]/.test(segment)) return undefined;
  }
  const joined = segments.join('/');
  if (BLOCKED_PATHS.has(joined)) return undefined;
  return `/${segments.map(encodeURIComponent).join('/')}`;
}

function hasBody(method: string): boolean {
  return !['GET', 'HEAD', 'OPTIONS', 'DELETE'].includes(method);
}

async function upstreamCode(response: Response): Promise<string | undefined> {
  const body = (await readJsonBody(response.clone())) as { code?: unknown } | undefined;
  return typeof body?.code === 'string' ? body.code : undefined;
}

function sessionEnded(
  state: Extract<SessionState, { kind: 'signed-out' | 'expired' }>,
  request: NextRequest,
) {
  const response = bffProblem(401, state.kind === 'expired' ? 'AUTH_REFRESH_INVALID' : 'AUTH_TOKEN_INVALID');
  const next = new NextResponse(response.body, { status: response.status, headers: response.headers });
  clearSessionCookies(next.cookies, cookieContext(request.headers));
  return next;
}

/**
 * Forwards a browser call under /api/backend/** to the backend with the session's bearer token. Refreshes
 * the token first when it is about to expire, and once more (then retries) when the backend answers 401
 * AUTH_TOKEN_EXPIRED. New tokens go back to the browser as HttpOnly cookies only.
 */
export async function forwardToBackend(request: NextRequest, segments: string[]): Promise<Response> {
  const path = backendPath(segments);
  if (!path) return bffProblem(404, 'NOT_FOUND');
  const method = request.method.toUpperCase();
  if (!isSafeMethod(method) && !isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return bffProblem(413, 'DOCUMENT_TOO_LARGE');
  const body = hasBody(method) ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > MAX_BODY_BYTES) return bffProblem(413, 'DOCUMENT_TOO_LARGE');

  const context = cookieContext(request.headers);
  const ip = forwardedFor(request.headers);
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const target = `${path}${request.nextUrl.search}`;

  let session = await resolveSession(request.cookies, context, { forwardedFor: ip });
  if (session.kind === 'signed-out' || session.kind === 'expired') return sessionEnded(session, request);
  if (session.kind === 'unavailable') return bffProblem(503, 'INTERNAL_ERROR');

  const send = (accessToken: string) =>
    backendFetch(target, { method, headers, body: body ?? null, accessToken, forwardedFor: ip });

  let upstream: Response;
  try {
    upstream = await send(session.accessToken);
    if (upstream.status === 401 && (await upstreamCode(upstream)) === 'AUTH_TOKEN_EXPIRED') {
      const retried = await resolveSession(request.cookies, context, {
        forceRefresh: true,
        forwardedFor: ip,
      });
      if (retried.kind === 'signed-out' || retried.kind === 'expired') return sessionEnded(retried, request);
      if (retried.kind === 'unavailable') return bffProblem(503, 'INTERNAL_ERROR');
      session = retried;
      upstream = await send(session.accessToken);
    }
  } catch (error) {
    if (error instanceof BackendUnavailableError) {
      bffLog.warn('Proxy: backend unavailable', { method, reason: error.reason });
      return bffProblem(error.reason === 'timeout' ? 504 : 503, 'INTERNAL_ERROR');
    }
    throw error;
  }

  const responseHeaders = new Headers();
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  if (!responseHeaders.has('cache-control')) responseHeaders.set('cache-control', 'no-store');
  const emptyBody = upstream.status === 204 || upstream.status === 304 || method === 'HEAD';
  const response = new NextResponse(emptyBody ? null : upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
  if (session.refreshed)
    writeSessionCookies(response.cookies, context, session.refreshed, session.persistent);
  if (upstream.status >= 500) bffLog.warn('Proxy: upstream error', { method, status: upstream.status });
  return response;
}
