import { ApiError } from '@/lib/api/errors';

/** The dashboard server's own sign-in routes; the backend's auth endpoints are never called from the browser. */
export type AuthRoute =
  | '/api/auth/login'
  | '/api/auth/mfa/verify'
  | '/api/auth/session/refresh'
  | '/api/auth/password/forgot'
  | '/api/auth/password/token-info'
  | '/api/auth/password/reset';

async function problemBody(response: Response): Promise<unknown> {
  if (!(response.headers.get('content-type') ?? '').includes('json')) return undefined;
  try {
    return await response.json();
  } catch (error) {
    throw new ApiError({ kind: 'server', status: response.status, cause: error });
  }
}

/** POSTs JSON to a sign-in route; resolves to the JSON answer (undefined for 202/204) or throws an ApiError. */
export async function postAuthRoute<T>(route: AuthRoute, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(route, {
      method: 'POST',
      credentials: 'same-origin',
      headers:
        body === undefined
          ? { accept: 'application/json' }
          : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw ApiError.fromThrown(error);
  }
  if (!response.ok) throw ApiError.fromProblem(response.status, await problemBody(response));
  if (response.status === 202 || response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
