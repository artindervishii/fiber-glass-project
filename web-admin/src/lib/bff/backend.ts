import { BACKEND_TIMEOUT_MS, backendUrl } from './config';

export class BackendUnavailableError extends Error {
  override name = 'BackendUnavailableError';
  constructor(
    readonly reason: 'timeout' | 'network',
    options?: { cause?: unknown },
  ) {
    super(`Backend ${reason}`, options);
  }
}

export interface BackendRequest {
  method?: string;
  body?: BodyInit | null;
  headers?: HeadersInit;
  accessToken?: string;
  /** X-Forwarded-For chain to pass on, so the backend's per-address limits see the user, not this server. */
  forwardedFor?: string;
}

/** Calls the backend. Throws BackendUnavailableError when it cannot be reached in time. */
export async function backendFetch(path: string, request: BackendRequest = {}): Promise<Response> {
  const headers = new Headers(request.headers);
  if (!headers.has('accept')) headers.set('accept', 'application/json, application/problem+json');
  if (request.accessToken) headers.set('authorization', `Bearer ${request.accessToken}`);
  if (request.forwardedFor) headers.set('x-forwarded-for', request.forwardedFor);
  try {
    return await fetch(`${backendUrl()}${path}`, {
      method: request.method ?? 'GET',
      headers,
      body: request.body ?? null,
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new BackendUnavailableError('timeout', { cause: error });
    }
    if (error instanceof TypeError) throw new BackendUnavailableError('network', { cause: error });
    throw error;
  }
}

/**
 * The X-Forwarded-For chain to pass on to the backend, unchanged. Next.js appends nothing itself: it fills the
 * header with the socket's peer address only when no proxy sent one, and route handlers cannot see the peer
 * behind a chain. The backend reads the chain right to left and trusts entries only from TRUSTED_PROXIES, so in
 * production this server must be reachable only through the reverse proxy.
 */
export function forwardedFor(headers: Headers): string | undefined {
  const chain = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return chain.length > 0 ? chain.join(', ') : undefined;
}
