import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from '@/api/schema';
import { ApiError } from './errors';

/** Browser calls go to the dashboard server, which adds the session's token and forwards them to the backend. */
export const BFF_BASE_URL = '/api/backend';

const REQUEST_TIMEOUT_MS = 30_000;

const timeout: Middleware = {
  onRequest({ request }) {
    return new Request(request, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
  },
};

/**
 * Typed client for the backend API through the BFF proxy. Paths are the contract's (`/api/v1/...`).
 * Use with `unwrap()` so failures become `ApiError`s.
 */
export const api = createClient<paths>({ baseUrl: BFF_BASE_URL, credentials: 'same-origin' });
api.use(timeout);

type FetchResult<T> = Promise<{ data?: T; error?: unknown; response: Response }>;

/** Resolves to the response data or throws an ApiError (problem+json mapped, network failures included). */
export async function unwrap<T>(request: FetchResult<T>): Promise<T> {
  let result: Awaited<FetchResult<T>>;
  try {
    result = await request;
  } catch (error) {
    throw ApiError.fromThrown(error);
  }
  if (result.response.ok) return result.data as T;
  throw ApiError.fromProblem(result.response.status, result.error);
}
