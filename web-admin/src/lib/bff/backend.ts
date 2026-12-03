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
  /** Browser address, forwarded so the backend's per-address limits see the user, not this server. */
  clientIp?: string;
}

/** Calls the backend. Throws BackendUnavailableError when it cannot be reached in time. */
export async function backendFetch(path: string, request: BackendRequest = {}): Promise<Response> {
  const headers = new Headers(request.headers);
  if (!headers.has('accept')) headers.set('accept', 'application/json, application/problem+json');
  if (request.accessToken) headers.set('authorization', `Bearer ${request.accessToken}`);
  if (request.clientIp) headers.set('x-forwarded-for', request.clientIp);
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

/** Address of the browser as reported by the reverse proxy (first X-Forwarded-For entry) or Next itself. */
export function clientIp(headers: Headers): string | undefined {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || headers.get('x-real-ip')?.trim() || undefined;
}
