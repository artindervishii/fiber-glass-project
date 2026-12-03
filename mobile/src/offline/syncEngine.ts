import { toApiError, type ApiError } from '@/api/errors';
import type { components } from '@/api/schema';

import {
  applyResults,
  applyReviewVerdicts,
  inReviewEventIds,
  markSending,
  recordFailedAttempt,
  recoverInterruptedSends,
  toEventInput,
  unsentEvents,
  type ReviewVerdict,
} from './outbox';
import type { AttendanceStatus } from './snapshot';

export type SyncRequest = components['schemas']['AttendanceSyncRequest'];
export type SyncResponse = components['schemas']['AttendanceSyncResponse'];

/** After this many failed sends a row is FAILED: shown as "Sync failed", retried on the next trigger. */
export const MAX_ATTEMPTS = 3;
/** The server accepts at most 200 events per request. */
export const BATCH_SIZE = 200;
const RETRY_DELAYS_MS = [5_000, 30_000];
/** Rows in review are asked about at most this often, unless the user taps Sync now. */
export const REVIEW_CHECK_INTERVAL_MS = 60_000;

/** Wait before the next automatic try after `attempts` failed sends. */
export function retryDelayMs(attempts: number): number {
  return RETRY_DELAYS_MS[attempts - 1] ?? 120_000;
}

export type SyncReason =
  'action' | 'appOpen' | 'foreground' | 'reconnect' | 'signedIn' | 'manual' | 'retry' | 'background';

export type SyncOutcome =
  /** Nothing waiting, or everything sent and answered. */
  | {
      kind: 'done';
      synced: number;
      rejected: number;
      needsReview: number;
      /** Rows that were in review and that a supervisor has resolved since. */
      resolved?: number;
    }
  /** The phone is offline: nothing was tried and no attempt was counted. */
  | { kind: 'offline'; pending: number }
  /** The server could not be reached or failed; attempts were counted. */
  | { kind: 'failed'; error: ApiError; pending: number }
  /** The session is gone (refresh failed): rows stay saved for this user. */
  | { kind: 'unauthorized'; pending: number };

export interface SyncEngineDeps {
  send: (request: SyncRequest) => Promise<SyncResponse>;
  getDeviceId: () => Promise<string>;
  now: () => number;
  /** False when NetInfo knows there is no connection. */
  isOnline: () => boolean;
  /** The status snapshot that came back with a batch (already includes the batch). */
  onSnapshot: (userId: string, status: AttendanceStatus, receivedAtMs: number) => void;
  /** Outbox rows of this user changed (status, verdicts). */
  onOutboxChanged: (userId: string) => void;
  onSyncStateChange?: (userId: string, syncing: boolean, outcome?: SyncOutcome) => void;
  /** The server's current verdicts for events it is reviewing (`POST /me/attendance/events/status`). */
  checkVerdicts?: (clientEventIds: string[]) => Promise<readonly ReviewVerdict[]>;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface SyncEngine {
  /**
   * Sends this user's unsent events in `occurredAt` order. One run at a time per engine; a request
   * during a run makes the run go once more at the end (so events added meanwhile are sent).
   */
  sync: (userId: string, reason: SyncReason) => Promise<SyncOutcome>;
  /** Stops the retry timer (sign-out, user switch). */
  cancelRetry: () => void;
  isSyncing: () => boolean;
}

function isAuthFailure(error: ApiError): boolean {
  return (
    error.kind === 'http' &&
    (error.status === 401 ||
      error.code === 'AUTH_TOKEN_EXPIRED' ||
      error.code === 'AUTH_TOKEN_INVALID' ||
      error.code === 'AUTH_REFRESH_INVALID' ||
      error.code === 'AUTH_PASSWORD_CHANGE_REQUIRED')
  );
}

export function createSyncEngine(deps: SyncEngineDeps): SyncEngine {
  const setTimer = deps.setTimer ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));
  const clearTimer =
    deps.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let running: Promise<SyncOutcome> | null = null;
  let runningUser: string | null = null;
  let again = false;
  let retryHandle: unknown = null;
  const lastReviewCheck = new Map<string, number>();

  function cancelRetry(): void {
    if (retryHandle !== null) clearTimer(retryHandle);
    retryHandle = null;
  }

  function scheduleRetry(userId: string): void {
    cancelRetry();
    const nowMs = deps.now();
    const next = unsentEvents(userId)
      .filter((event) => event.status === 'SAVED' && event.nextAttemptAtMs !== undefined)
      .reduce<number | null>((min, event) => {
        const at = event.nextAttemptAtMs as number;
        return min === null || at < min ? at : min;
      }, null);
    if (next === null) return;
    retryHandle = setTimer(
      () => {
        retryHandle = null;
        void engine.sync(userId, 'retry');
      },
      Math.max(0, next - nowMs),
    );
  }

  async function runOnce(userId: string): Promise<SyncOutcome> {
    let synced = 0;
    let rejected = 0;
    let needsReview = 0;
    // Leftovers of a run that never got its answer (app killed mid-request): send them again.
    recoverInterruptedSends(userId);
    for (;;) {
      const pending = unsentEvents(userId);
      if (pending.length === 0) return { kind: 'done', synced, rejected, needsReview };
      if (!deps.isOnline()) return { kind: 'offline', pending: pending.length };

      const batch = pending.slice(0, BATCH_SIZE);
      const ids = batch.map((event) => event.clientEventId);
      const deviceId = await deps.getDeviceId();
      markSending(userId, ids, deps.now());
      deps.onOutboxChanged(userId);

      let response: SyncResponse;
      try {
        response = await deps.send({
          deviceId,
          sentAt: new Date(deps.now()).toISOString(),
          events: batch.map(toEventInput),
        });
      } catch (thrown) {
        const error = toApiError(thrown);
        if (isAuthFailure(error)) {
          recoverInterruptedSends(userId);
          deps.onOutboxChanged(userId);
          return { kind: 'unauthorized', pending: pending.length };
        }
        recordFailedAttempt(userId, ids, {
          nowMs: deps.now(),
          maxAttempts: MAX_ATTEMPTS,
          retryDelayMs,
          ...(error.reference ? { reference: error.reference } : {}),
        });
        deps.onOutboxChanged(userId);
        return { kind: 'failed', error, pending: pending.length };
      }

      const receivedAtMs = deps.now();
      const applied = applyResults(userId, response.results, receivedAtMs);
      // Rows the server did not answer for go back to waiting; they are sent again next time.
      recoverInterruptedSends(userId);
      synced += applied.synced;
      rejected += applied.rejected;
      needsReview += applied.needsReview;
      deps.onSnapshot(userId, response.status, receivedAtMs);
      deps.onOutboxChanged(userId);
      const answered = applied.synced + applied.rejected + applied.needsReview;
      if (answered === 0) {
        return { kind: 'done', synced, rejected, needsReview };
      }
    }
  }

  /**
   * Asks the server about rows still in review and stores the verdicts a supervisor has given since.
   * A failed check changes nothing: the rows stay in review and the next run asks again.
   */
  async function refreshReviews(userId: string, reason: SyncReason): Promise<number> {
    const check = deps.checkVerdicts;
    if (!check || !deps.isOnline()) return 0;
    const ids = inReviewEventIds(userId);
    if (ids.length === 0) return 0;
    const nowMs = deps.now();
    const last = lastReviewCheck.get(userId);
    if (reason !== 'manual' && last !== undefined && nowMs - last < REVIEW_CHECK_INTERVAL_MS) return 0;
    lastReviewCheck.set(userId, nowMs);
    let resolved = 0;
    try {
      for (let start = 0; start < ids.length; start += BATCH_SIZE) {
        resolved += applyReviewVerdicts(userId, await check(ids.slice(start, start + BATCH_SIZE)));
      }
    } catch (thrown) {
      console.warn('Checking reviewed attendance events failed', toApiError(thrown).kind);
    }
    if (resolved > 0) deps.onOutboxChanged(userId);
    return resolved;
  }

  async function loop(userId: string, reason: SyncReason): Promise<SyncOutcome> {
    let outcome: SyncOutcome;
    do {
      again = false;
      outcome = await runOnce(userId);
      if (outcome.kind !== 'done') break;
    } while (again);
    if (outcome.kind !== 'done') return outcome;
    const resolved = await refreshReviews(userId, reason);
    return resolved > 0 ? { ...outcome, resolved } : outcome;
  }

  const engine: SyncEngine = {
    sync(userId, reason) {
      if (running) {
        if (runningUser === userId) {
          again = true;
          return running;
        }
        // Another user's run is still finishing; start after it so rows never mix.
        return running.then(() => engine.sync(userId, reason));
      }
      cancelRetry();
      runningUser = userId;
      deps.onSyncStateChange?.(userId, true);
      running = loop(userId, reason)
        .then(
          (outcome) => {
            if (outcome.kind === 'failed') scheduleRetry(userId);
            deps.onSyncStateChange?.(userId, false, outcome);
            return outcome;
          },
          (error: unknown) => {
            // Storage failures: keep rows as they are; the next trigger tries again.
            const apiError = toApiError(error);
            console.error('Attendance sync run failed', apiError.kind);
            const outcome: SyncOutcome = { kind: 'failed', error: apiError, pending: 0 };
            deps.onSyncStateChange?.(userId, false, outcome);
            return outcome;
          },
        )
        .finally(() => {
          running = null;
          runningUser = null;
        });
      return running;
    },
    cancelRetry,
    isSyncing: () => running !== null,
  };
  return engine;
}
