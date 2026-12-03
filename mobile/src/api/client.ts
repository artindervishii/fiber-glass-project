import createClient from 'openapi-fetch';

import type { paths } from '@/api/schema';

import { getApiBaseUrl } from './config';
import { ApiError, apiErrorFromResponse, toApiError } from './errors';

/**
 * Budget for a whole request: connecting, sending and reading the answer. On Android, connecting alone
 * has a much shorter timeout in the native HTTP client (plugins/withConnectTimeout.js), so a server that
 * doesn't take the connection fails within seconds while a slow answer over a weak signal still has time.
 */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Hooks the auth feature registers at startup. Kept as a registry so the API layer has no import
 * dependency on the auth store (which itself uses this client).
 */
export interface AuthHooks {
  /** Current access token if it is still valid, else null. */
  getAccessToken: () => string | null;
  /** Exchanges the refresh token for a new access token; resolves null if the session is gone. */
  refresh: () => Promise<string | null>;
  /** The server rejected our credentials for good (refresh failed, token invalid). */
  onSessionExpired: () => void;
  /** The server answered 403 AUTH_PASSWORD_CHANGE_REQUIRED (password reset by an administrator). */
  onPasswordChangeRequired: () => void;
}

let authHooks: AuthHooks | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerAuthHooks(hooks: AuthHooks | null): void {
  authHooks = hooks;
}

/** Single-flight refresh: concurrent 401s share one refresh request. */
export function refreshAccessToken(): Promise<string | null> {
  if (!authHooks) return Promise.resolve(null);
  if (!refreshInFlight) {
    const hooks = authHooks;
    refreshInFlight = hooks.refresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function send(request: Request): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  // Abort on our timeout or when the caller (e.g. TanStack Query) cancels.
  const onCallerAbort = () => controller.abort();
  request.signal?.addEventListener('abort', onCallerAbort);
  try {
    return await fetch(new Request(request, { signal: controller.signal }));
  } catch (error) {
    if (request.signal?.aborted) throw error;
    throw toApiError(error);
  } finally {
    clearTimeout(timer);
    request.signal?.removeEventListener('abort', onCallerAbort);
  }
}

function withBearer(request: Request, token: string | null): Request {
  const next = new Request(request);
  if (token) next.headers.set('Authorization', `Bearer ${token}`);
  return next;
}

async function readProblem(response: Response): Promise<unknown> {
  try {
    return await response.clone().json();
  } catch {
    // Not JSON (e.g. a proxy error page): classified by status alone.
    return null;
  }
}

/**
 * fetch used by the authenticated client: adds the bearer token, refreshes once on
 * 401 AUTH_TOKEN_EXPIRED and retries the request once with the new token. 403
 * AUTH_PASSWORD_CHANGE_REQUIRED sends the session to the password change screen.
 */
async function authFetch(request: Request): Promise<Response> {
  const retryable = request.clone();
  let token = authHooks?.getAccessToken() ?? null;
  if (!token && authHooks) token = await refreshAccessToken();

  const response = await send(withBearer(request, token));
  if (!authHooks || (response.status !== 401 && response.status !== 403)) return response;

  const problem = await readProblem(response);
  const code = apiErrorFromResponse(response.status, problem).code;
  if (response.status === 403) {
    if (code === 'AUTH_PASSWORD_CHANGE_REQUIRED') authHooks.onPasswordChangeRequired();
    return response;
  }
  if (code === 'AUTH_TOKEN_EXPIRED') {
    const fresh = await refreshAccessToken();
    if (fresh) return send(withBearer(retryable, fresh));
  }
  authHooks.onSessionExpired();
  return response;
}

function requireBaseUrl(): string {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new ApiError({ kind: 'config' });
  return baseUrl;
}

type Client = ReturnType<typeof createClient<paths>>;

function lazyClient(fetchImpl: (request: Request) => Promise<Response>): Client {
  let instance: Client | null = null;
  return new Proxy({} as Client, {
    get(_target, prop: keyof Client) {
      instance ??= createClient<paths>({ baseUrl: requireBaseUrl(), fetch: fetchImpl });
      return instance[prop];
    },
  });
}

/** Typed client for authenticated endpoints. */
export const api = lazyClient(authFetch);

/** Typed client for endpoints that must not carry or refresh tokens (login, refresh, logout). */
export const publicApi = lazyClient(send);

/** Result shape of every openapi-fetch call. */
interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Awaits an openapi-fetch call and returns its data, throwing an ApiError for any error status.
 * Use for 204 endpoints too (resolves undefined).
 *
 *   const me = await unwrap(api.GET('/api/v1/me'));
 */
export async function unwrap<T>(call: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>;
  try {
    result = await call;
  } catch (error) {
    throw toApiError(error);
  }
  if (!result.response.ok) throw apiErrorFromResponse(result.response.status, result.error);
  return result.data as T;
}
