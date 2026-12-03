import { createHash } from 'node:crypto';
import { BackendUnavailableError, backendFetch } from './backend';
import type { TokenResponse } from './cookies';
import { bffLog } from './log';
import { readJsonBody } from './problem';

export type RefreshResult =
  { kind: 'ok'; tokens: TokenResponse } | { kind: 'invalid'; code: string } | { kind: 'unavailable' };

interface RefreshStore {
  inflight: Map<string, Promise<RefreshResult>>;
  recent: Map<string, { result: RefreshResult; until: number }>;
}

/**
 * How long the outcome of a refresh is reused for the same (old) refresh token. Requests that left the
 * browser before it stored the new cookies still carry the old token: they get the same new pair instead of
 * rotating again, which the backend would treat as token reuse.
 */
const RECENT_MS = 60_000;

const STORE_KEY = Symbol.for('fiberglass-aa.bff.refresh');

/** Shared across route handlers and the proxy, which may be bundled separately in one server process. */
function store(): RefreshStore {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: RefreshStore };
  holder[STORE_KEY] ??= { inflight: new Map(), recent: new Map() };
  return holder[STORE_KEY];
}

function keyOf(refreshToken: string, deviceId: string): string {
  return createHash('sha256').update(refreshToken).update('\u0000').update(deviceId).digest('base64url');
}

function prune(recent: RefreshStore['recent'], now: number) {
  for (const [key, entry] of recent) if (entry.until <= now) recent.delete(key);
}

async function callRefresh(
  refreshToken: string,
  deviceId: string,
  forwardedFor?: string,
): Promise<RefreshResult> {
  let response: Response;
  try {
    response = await backendFetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken, deviceId }),
      forwardedFor,
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) {
      bffLog.warn('Token refresh: backend unavailable', { reason: error.reason });
      return { kind: 'unavailable' };
    }
    throw error;
  }
  if (response.ok) return { kind: 'ok', tokens: (await response.json()) as TokenResponse };
  if (response.status >= 500 || response.status === 429) {
    bffLog.warn('Token refresh failed upstream', { status: response.status });
    return { kind: 'unavailable' };
  }
  const body = ((await readJsonBody(response)) ?? {}) as { code?: unknown; reference?: unknown };
  const code = typeof body.code === 'string' ? body.code : 'AUTH_REFRESH_INVALID';
  bffLog.info('Token refresh rejected', {
    status: response.status,
    code,
    reference: typeof body.reference === 'string' ? body.reference : undefined,
  });
  return { kind: 'invalid', code };
}

/**
 * Refreshes a session once, however many requests ask at the same time (single flight per refresh token in
 * this server process), and reuses the outcome briefly for late requests with the same token.
 */
export function refreshSession(
  refreshToken: string,
  deviceId: string,
  forwardedFor?: string,
): Promise<RefreshResult> {
  const { inflight, recent } = store();
  const now = Date.now();
  prune(recent, now);
  const key = keyOf(refreshToken, deviceId);
  const cached = recent.get(key);
  if (cached) return Promise.resolve(cached.result);
  const pending = inflight.get(key);
  if (pending) return pending;
  const flight = callRefresh(refreshToken, deviceId, forwardedFor)
    .then((result) => {
      if (result.kind !== 'unavailable') recent.set(key, { result, until: Date.now() + RECENT_MS });
      return result;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, flight);
  return flight;
}

/** Test helper: forget all in-flight and recent refreshes. */
export function resetRefreshStore(): void {
  const { inflight, recent } = store();
  inflight.clear();
  recent.clear();
}
