import { api, unwrap } from '@/api';

/**
 * Phase-4 endpoints (qualifications, briefings, site reports) are not in the generated `schema.d.ts` yet, so
 * the typed client cannot name them. Same client, same auth handling, untyped paths; the result types come
 * from each feature's `types.ts`, which follow the phase-4 contract names. Removed once the schema is
 * regenerated from the merged backend.
 */
type Query = Record<string, string | number | boolean | undefined>;

interface RequestInit {
  params?: { query?: Query };
  body?: unknown;
}

interface Result {
  data?: unknown;
  error?: unknown;
  response: Response;
}

interface UntypedClient {
  GET: (path: string, init?: RequestInit) => Promise<Result>;
  POST: (path: string, init?: RequestInit) => Promise<Result>;
  PUT: (path: string, init?: RequestInit) => Promise<Result>;
  DELETE: (path: string, init?: RequestInit) => Promise<Result>;
}

const client = api as unknown as UntypedClient;

function call<T>(method: keyof UntypedClient, path: string, init?: RequestInit): Promise<T> {
  return unwrap(client[method](path, init)) as Promise<T>;
}

export const http = {
  get: <T>(path: string, query?: Query) => call<T>('GET', path, query ? { params: { query } } : undefined),
  post: <T>(path: string, body?: unknown) => call<T>('POST', path, body === undefined ? undefined : { body }),
  put: <T>(path: string, body: unknown) => call<T>('PUT', path, { body }),
  delete: (path: string) => call<void>('DELETE', path),
};
