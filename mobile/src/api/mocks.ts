/**
 * Dev-only API mocks (EXPO_PUBLIC_API_MOCKS=1). Each feature puts its handlers in
 * `src/features/<feature>/mocks.ts` as a default export built with `defineMocks([...])`; they are
 * discovered automatically (see `loadFeatureMocks`). Requests without a matching handler go to the
 * real backend. Mocks are deleted before release.
 *
 *   export default defineMocks([
 *     { method: 'GET', path: '/api/v1/me/leave/balance', handle: () => json(200, { ... }) },
 *     { method: 'POST', path: '/api/v1/me/leave-requests/{id}/cancel', handle: ({ params }) => noContent() },
 *   ]);
 */

import { ApiError } from './errors';

export type MockMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface MockRequest {
  method: MockMethod;
  url: URL;
  /** Values of `{name}` segments in the handler path. */
  params: Record<string, string>;
  query: URLSearchParams;
  headers: Headers;
  /** Parsed JSON body, or null. */
  body: unknown;
}

export interface MockHandler {
  method: MockMethod;
  /** Path template including `/api/v1`, e.g. `/api/v1/me/leave-requests/{id}`. */
  path: string;
  /** Simulated latency in ms (default 300). */
  delayMs?: number;
  handle: (request: MockRequest) => Response | Promise<Response>;
}

export function defineMocks(handlers: MockHandler[]): MockHandler[] {
  return handlers;
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function problem(
  status: number,
  code: string,
  fieldErrors: { field: string; code: string }[] = [],
  extensions: Record<string, unknown> = {},
): Response {
  return new Response(
    JSON.stringify({
      type: 'about:blank',
      title: code,
      status,
      code,
      reference: 'MOCK-0000',
      fieldErrors,
      ...extensions,
    }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Makes the next requests fail as if the phone were offline (dev toggle for offline states). */
let simulateOffline = false;
export function setMockOffline(offline: boolean): void {
  simulateOffline = offline;
}

const registry: { handler: MockHandler; pattern: RegExp; names: string[] }[] = [];

export function registerMocks(handlers: MockHandler[]): void {
  for (const handler of handlers) {
    const names: string[] = [];
    const source = handler.path
      .split('/')
      .map((segment) => {
        const match = /^\{(\w+)\}$/.exec(segment);
        if (match?.[1]) {
          names.push(match[1]);
          return '([^/]+)';
        }
        return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    registry.push({ handler, pattern: new RegExp(`^${source}/?$`), names });
  }
}

export function clearMocks(): void {
  registry.length = 0;
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.clone().text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Multipart or other non-JSON bodies are passed as raw text.
    return text;
  }
}

/** Returns a mocked Response, or null when no handler matches. */
export async function handleWithMocks(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase() as MockMethod;
  for (const { handler, pattern, names } of registry) {
    if (handler.method !== method) continue;
    const match = pattern.exec(url.pathname);
    if (!match) continue;
    if (simulateOffline) throw new ApiError({ kind: 'network' });
    const params = Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1] ?? '')]));
    await new Promise((resolve) => setTimeout(resolve, handler.delayMs ?? 300));
    return handler.handle({
      method,
      url,
      params,
      query: url.searchParams,
      headers: request.headers,
      body: await readJsonBody(request),
    });
  }
  return null;
}

/**
 * Registers every feature's `mocks.ts` default export. Called once from the root layout when mocks are
 * enabled. `require.context` is resolved by Metro at bundle time.
 */
export function loadFeatureMocks(): void {
  const context = require.context('../features', true, /\/mocks\.ts$/);
  for (const key of context.keys()) {
    const mod = context(key) as { default?: MockHandler[] };
    if (Array.isArray(mod.default)) registerMocks(mod.default);
  }
}
