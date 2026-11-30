import NetInfo from '@react-native-community/netinfo';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { setLogoutWarning, useSessionStore } from '@/features/auth';

import { leaveKeys } from '../api';
import {
  enqueueCertificate,
  entriesFor,
  linkToRequest,
  processQueue,
  pruneStaleDrafts,
  removeEntries,
  retryEntry,
  unsentCount,
  useCertificateQueueStore,
  type QueueEntry,
} from './certificateQueue';
import type { PickedFile } from './fileRules';

/** The signed-in (or locked) user whose queue may be shown and sent. */
function useQueueUserId(): string | undefined {
  return useSessionStore((s) => (s.status === 'signedIn' || s.status === 'locked' ? s.user?.id : undefined));
}

function refreshAfter(client: QueryClient, userId: string): void {
  processQueue(userId).then(
    ({ attachedTo }) => {
      for (const request of attachedTo) client.setQueryData(leaveKeys.request(request.id), request);
      if (attachedTo.length > 0) void client.invalidateQueries({ queryKey: ['leave', 'requests'] });
    },
    (error: unknown) =>
      console.warn('Certificate queue run failed', error instanceof Error ? error.name : 'unknown'),
  );
}

/**
 * Queue entries of the signed-in user: those of one request, or (`null`) those of the unsent form.
 * Another user's entries are never returned.
 */
export function useCertificateEntries(leaveRequestId: string | null): QueueEntry[] {
  const userId = useQueueUserId();
  const all = useCertificateQueueStore((s) => (userId ? s.byUser[userId] : undefined));
  useEffect(() => {
    // Loads the user's persisted entries into the store on first use.
    if (userId) entriesFor(userId);
  }, [userId]);
  return useMemo(
    () =>
      (all ?? []).filter((entry) =>
        leaveRequestId === null ? !entry.leaveRequestId : entry.leaveRequestId === leaveRequestId,
      ),
    [all, leaveRequestId],
  );
}

export function useUploadProgress(entryId: string): number {
  return useCertificateQueueStore((s) => s.progress[entryId] ?? 0);
}

/** Add, retry and remove certificate files for the signed-in user; each change starts a queue run. */
export function useCertificateActions() {
  const userId = useQueueUserId();
  const client = useQueryClient();

  const add = useCallback(
    async (file: PickedFile, leaveRequestId?: string) => {
      if (!userId) throw new Error('Not signed in');
      const entry = await enqueueCertificate(userId, file, leaveRequestId);
      refreshAfter(client, userId);
      return entry;
    },
    [userId, client],
  );

  const retry = useCallback(
    (entryId: string) => {
      if (!userId) return;
      retryEntry(userId, entryId);
      refreshAfter(client, userId);
    },
    [userId, client],
  );

  const remove = useCallback(
    (entryIds: readonly string[]) => {
      if (userId) removeEntries(userId, entryIds);
    },
    [userId],
  );

  const link = useCallback(
    (entryIds: readonly string[], leaveRequestId: string) => {
      if (!userId) return;
      linkToRequest(userId, entryIds, leaveRequestId);
      refreshAfter(client, userId);
    },
    [userId, client],
  );

  return { add, retry, remove, link };
}

/**
 * Sends queued certificates in the background: on sign-in, when the connection returns and when the
 * app comes back to the foreground. Keeps the logout warning in step with unsent files.
 */
export function useCertificateQueueRunner(): void {
  const userId = useQueueUserId();
  const client = useQueryClient();
  const { t } = useTranslation('leave');

  useEffect(() => {
    if (!userId) return;
    pruneStaleDrafts(userId);
    refreshAfter(client, userId);
    const offNet = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) refreshAfter(client, userId);
    });
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') refreshAfter(client, userId);
    });
    return () => {
      offNet();
      app.remove();
    };
  }, [userId, client]);

  const entries = useCertificateQueueStore((s) => (userId ? s.byUser[userId] : undefined));
  useEffect(() => {
    const count = userId ? unsentCount(userId) : 0;
    setLogoutWarning('certificates', count > 0 ? t('certificate.logoutWarning', { count }) : null);
  }, [userId, entries, t]);
}
