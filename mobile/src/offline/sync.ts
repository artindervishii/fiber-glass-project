import { router } from 'expo-router';
import { t } from 'i18next';

import { api, queryClient, unwrap } from '@/api';
import { showToast } from '@/components';
import { getDeviceId, useSessionStore } from '@/features/auth';

import { resetFailed } from './outbox';
import {
  loadOfflineUser,
  recordSyncState,
  reloadOfflineEvents,
  storeSnapshot,
  useOfflineStore,
} from './store';
import { createSyncEngine, type SyncOutcome, type SyncReason } from './syncEngine';

/** Query keys shared with the Hours and Notifications features (caches line up across screens). */
export const ATTENDANCE_STATUS_KEY = ['attendance', 'status'] as const;
export const TIMESHEETS_KEY = ['timesheets'] as const;

/** The user whose outbox may be read and sent right now: signed in (or locked behind biometrics). */
export function activeUserId(): string | null {
  const { status, user } = useSessionStore.getState();
  return (status === 'signedIn' || status === 'locked') && user ? user.id : null;
}

function afterRun(
  userId: string,
  outcome: SyncOutcome,
  previous: SyncOutcome | null,
  reason: SyncReason,
): void {
  if (activeUserId() !== userId) return;
  if (outcome.kind !== 'done') return;
  const changed = outcome.synced + outcome.rejected + outcome.needsReview;
  if (changed === 0) return;
  void queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
  const wasStuck = previous?.kind === 'offline' || previous?.kind === 'failed' || reason === 'reconnect';
  if (wasStuck && outcome.synced > 0) {
    showToast({
      message: t('sync:toast.backOnline', { count: outcome.synced }),
      tone: 'success',
      position: 'bottom',
    });
  }
  if (outcome.rejected + outcome.needsReview > 0) {
    showToast({
      message: t('sync:toast.needsAttention', { count: outcome.rejected + outcome.needsReview }),
      tone: 'error',
      position: 'bottom',
      action: { label: t('sync:toast.view'), onPress: () => router.push('/sync') },
    });
  }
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
});

/** Sends the signed-in user's unsent events now (no-op when signed out). */
export function requestSync(reason: SyncReason): Promise<SyncOutcome | null> {
  const userId = activeUserId();
  if (!userId) return Promise.resolve(null);
  if (useOfflineStore.getState().userId !== userId) loadOfflineUser(userId);
  const previous = useOfflineStore.getState().lastOutcome;
  return syncEngine.sync(userId, reason).then((outcome) => {
    afterRun(userId, outcome, previous, reason);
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
