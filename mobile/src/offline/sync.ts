import { api, queryClient, unwrap } from '@/api';
import { getDeviceId } from '@/features/auth/secureStorage';
import { useSessionStore } from '@/features/auth/session';

import { parseReviewVerdicts, resetFailed, type ReviewVerdict } from './outbox';
import {
  loadOfflineUser,
  recordSyncState,
  reloadOfflineEvents,
  storeSnapshot,
  useOfflineStore,
} from './store';
import { createSyncEngine, type SyncOutcome, type SyncReason } from './syncEngine';

/**
 * The sync engine wired to the API and the offline store. No UI here: this module is also loaded by
 * the background tasks when the OS starts the app without a screen (see `index.ts`).
 */

/** Query keys shared with the Hours and Notifications features (caches line up across screens). */
export const ATTENDANCE_STATUS_KEY = ['attendance', 'status'] as const;
export const TIMESHEETS_KEY = ['timesheets'] as const;

/**
 * User a background task verified from secure storage. Only used while the session store never
 * booted in this JS runtime (the OS started it for a task); once the app boots, the session decides.
 */
let backgroundUserId: string | null = null;

export function setBackgroundUser(userId: string | null): void {
  backgroundUserId = userId;
}

/** The user whose outbox may be read and sent right now: signed in (or locked behind biometrics). */
export function activeUserId(): string | null {
  const { status, user } = useSessionStore.getState();
  if (status === 'booting') return backgroundUserId;
  return (status === 'signedIn' || status === 'locked') && user ? user.id : null;
}

export interface SyncFinished {
  userId: string;
  reason: SyncReason;
  outcome: SyncOutcome;
  previous: SyncOutcome | null;
}

const finishedListeners = new Set<(event: SyncFinished) => void>();

/** Runs after every sync run (the UI shows "Back online" / "needs a look" from it). */
export function onSyncFinished(listener: (event: SyncFinished) => void): () => void {
  finishedListeners.add(listener);
  return () => finishedListeners.delete(listener);
}

/**
 * `POST /me/attendance/events/status` as agreed with the backend: `{ clientEventIds }` in, the
 * current `{ clientEventId, status, code? }` of each out. Typed locally because the generated schema
 * does not list the endpoint yet; the answer is checked by `parseReviewVerdicts`.
 */
interface EventStatusClient {
  POST: (
    path: '/api/v1/me/attendance/events/status',
    init: { body: { clientEventIds: string[] } },
  ) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
}

async function checkVerdicts(clientEventIds: string[]): Promise<ReviewVerdict[]> {
  const client = api as unknown as EventStatusClient;
  const data = await unwrap(client.POST('/api/v1/me/attendance/events/status', { body: { clientEventIds } }));
  return parseReviewVerdicts(data);
}

export const syncEngine = createSyncEngine({
  send: (body) => unwrap(api.POST('/api/v1/me/attendance/events/sync', { body })),
  getDeviceId,
  now: () => Date.now(),
  isOnline: () => useOfflineStore.getState().online,
  onSnapshot: (userId, status, receivedAtMs) => {
    storeSnapshot(userId, status, receivedAtMs);
    if (activeUserId() === userId) queryClient.setQueryData(ATTENDANCE_STATUS_KEY, status);
  },
  onOutboxChanged: (userId) => reloadOfflineEvents(userId),
  onSyncStateChange: (userId, syncing, outcome) => recordSyncState(userId, syncing, outcome),
  checkVerdicts,
});

function afterRun(event: SyncFinished): void {
  if (activeUserId() !== event.userId) return;
  const { outcome } = event;
  if (outcome.kind === 'done' && outcome.synced + outcome.rejected + outcome.needsReview > 0) {
    void queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
  }
  if (outcome.kind === 'done' && (outcome.resolved ?? 0) > 0) {
    // A rejected entry no longer counts toward the hours: totals and today's status change.
    void queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
    void queryClient.invalidateQueries({ queryKey: ATTENDANCE_STATUS_KEY });
  }
  for (const listener of finishedListeners) {
    try {
      listener(event);
    } catch (error) {
      console.error('Sync listener failed', error instanceof Error ? error.name : 'unknown');
    }
  }
}

/** Sends the active user's unsent events now (no-op when nobody is signed in). */
export function requestSync(reason: SyncReason): Promise<SyncOutcome | null> {
  const userId = activeUserId();
  if (!userId) return Promise.resolve(null);
  if (useOfflineStore.getState().userId !== userId) loadOfflineUser(userId);
  const previous = useOfflineStore.getState().lastOutcome;
  return syncEngine.sync(userId, reason).then((outcome) => {
    afterRun({ userId, reason, outcome, previous });
    return outcome;
  });
}

/** "Try again" on the sync screen: failed rows get fresh attempts and go out now. */
export function retryFailedSync(): Promise<SyncOutcome | null> {
  const userId = activeUserId();
  if (!userId) return Promise.resolve(null);
  resetFailed(userId);
  reloadOfflineEvents(userId);
  return requestSync('manual');
}
