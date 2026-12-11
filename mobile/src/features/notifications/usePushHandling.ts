import { useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { toApiError } from '@/api';
import { onSignedOut, useSessionStore } from '@/features/auth';
import { clearViewedDocuments } from '@/features/leave/certificates/viewer';

import { markReadQuietly, notificationKeys } from './api';
import { forgetRegistration, registerDeviceIfPermitted } from './push';
import {
  isAttendanceNotification,
  parsePushData,
  queriesForTarget,
  routeForTarget,
  type TargetRoute,
} from './targets';
import type { AppNotification, NotificationPage } from './types';
import { isWorkReminder } from './workReminders';

function invalidateAll(client: QueryClient, queryKeys: readonly (readonly string[])[]): void {
  for (const queryKey of queryKeys) void client.invalidateQueries({ queryKey: [...queryKey] });
}

/** What notifications about leave or corrections make stale, without duplicates. */
function queriesForNotifications(
  notifications: readonly Pick<AppNotification, 'target'>[],
): (readonly string[])[] {
  const keys = new Map<string, readonly string[]>();
  for (const notification of notifications)
    for (const key of queriesForTarget(notification.target.screen)) keys.set(JSON.stringify(key), key);
  return [...keys.values()];
}

function useSignedInUserId(): string | undefined {
  return useSessionStore((s) => (s.status === 'signedIn' || s.status === 'locked' ? s.user?.id : undefined));
}

/**
 * Keeps this device registered for the signed-in user: on sign-in, when the app returns to the
 * foreground (the permission may have been granted in the meantime, e.g. by Home's first Start Work)
 * and when the push token changes.
 */
export function usePushRegistration(): void {
  const userId = useSignedInUserId();
  useEffect(() => {
    if (!userId) return;
    const register = (force = false) =>
      registerDeviceIfPermitted(userId, { force }).catch((error: unknown) =>
        console.warn('Device registration failed', toApiError(error).kind),
      );
    void register();
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') void register();
    });
    const token = Notifications.addPushTokenListener(() => void register(true));
    return () => {
      app.remove();
      token.remove();
    };
  }, [userId]);

  useEffect(
    () =>
      onSignedOut(() => {
        // Nothing of the previous user stays in the tray or the cache.
        forgetRegistration();
        clearViewedDocuments();
        Notifications.dismissAllNotificationsAsync().catch((error: unknown) =>
          console.warn(
            'Clearing presented notifications failed',
            error instanceof Error ? error.name : 'unknown',
          ),
        );
      }),
    [],
  );
}

/**
 * Opens the screen a tapped push is about, on a warm start (listener) and a cold start (last
 * response), once someone is signed in and the navigator is ready. Arriving pushes refresh the unread
 * count and the list, and a push about leave or a correction the screens that show its status. A work
 * reminder opens Home and refreshes the attendance status (it has no entry in the list). If the worker
 * already clocked in offline, Home shows that from the outbox; the server just did not know yet.
 */
export function usePushResponses(): void {
  const router = useRouter();
  const client = useQueryClient();
  const userId = useSignedInUserId();
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const pending = useRef<{ route: TargetRoute; notificationId?: string } | null>(null);
  const handled = useRef(new Set<string>());

  const flush = useCallback(() => {
    const next = pending.current;
    if (!next || !userId || !navigationReady) return;
    pending.current = null;
    router.push(next.route);
    if (next.notificationId) void markReadQuietly(client, next.notificationId);
  }, [router, client, userId, navigationReady]);

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
    flush();
  }, [flush]);

  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse) => {
      // Attendance handles its own taps and actions, cold start included: leave the response to it.
      if (isAttendanceNotification(response.notification.request.content.data)) return;
      const key = response.notification.request.identifier;
      if (handled.current.has(key)) return;
      handled.current.add(key);
      const parsed = parsePushData(response.notification.request.content.data);
      pending.current = parsed
        ? { route: routeForTarget(parsed.target), notificationId: parsed.notificationId }
        : { route: { pathname: '/notifications' } };
      Notifications.clearLastNotificationResponse();
      flushRef.current();
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    const responses = Notifications.addNotificationResponseReceivedListener(handle);
    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (isWorkReminder(notification.request.content.data)) {
        // Home's status (and job sites) come fresh: the reminder means the schedule's start or end is now.
        void client.invalidateQueries({ queryKey: ['attendance'] });
        return;
      }
      void client.invalidateQueries({ queryKey: notificationKeys.all });
      invalidateAll(
        client,
        queriesForTarget(parsePushData(notification.request.content.data)?.target.screen),
      );
    });
    return () => {
      responses.remove();
      received.remove();
    };
  }, [client]);
}

/** Queries a new notification may have changed (a decision on leave or a correction, an urgent announcement). */
const AFFECTED_BY_DECISIONS = [['timesheets'], ['leave'], ['corrections'], notificationKeys.urgent] as const;

type ListData = InfiniteData<NotificationPage, number>;

/** Newest creation time among the notifications, in ms; null for an empty list. */
function newestCreatedAt(items: readonly AppNotification[]): number | null {
  return items.reduce<number | null>((newest, n) => {
    const at = Date.parse(n.createdAt);
    return Number.isNaN(at) || (newest !== null && newest >= at) ? newest : at;
  }, null);
}

/**
 * Keeps leave, corrections and hours current without a pull to refresh, and without polling:
 * - when the unread count goes up (a push arrived, or Home's bell refetched it on return to the app),
 *   the hours, leave and correction screens and Home's urgent banner refetch;
 * - when the notification centre's list refreshes with newer notifications about leave or a correction,
 *   the screens showing that status refetch (seen with no push: the centre showed "Leave approved"
 *   while the leave list still said Pending).
 */
export function useRefreshOnNewNotifications(): void {
  const client = useQueryClient();
  useEffect(() => {
    const countKey = JSON.stringify(notificationKeys.unreadCount);
    const listKey = JSON.stringify(notificationKeys.list);
    let lastCount: number | undefined;
    // Newest notification time already seen in the list; undefined until the first page arrives.
    let newestSeen: number | null | undefined;
    return client.getQueryCache().subscribe((event) => {
      const key = JSON.stringify(event.query.queryKey);
      if (key !== countKey && key !== listKey) return;
      if (event.type === 'removed') {
        // Signed out or the cache was cleared: the next user's first load is a new baseline.
        if (key === countKey) lastCount = undefined;
        else newestSeen = undefined;
        return;
      }
      if (event.type !== 'updated') return;
      if (key === countKey) {
        const count = event.query.state.data;
        if (typeof count !== 'number') return;
        if (lastCount !== undefined && count > lastCount) invalidateAll(client, AFFECTED_BY_DECISIONS);
        lastCount = count;
        return;
      }
      const data = event.query.state.data as ListData | undefined;
      if (!data) return;
      const items = data.pages.flatMap((page) => page.items);
      if (newestSeen !== undefined) {
        const seen = newestSeen;
        const fresh = items.filter((n) => seen === null || Date.parse(n.createdAt) > seen);
        invalidateAll(client, queriesForNotifications(fresh));
      }
      const newest = newestCreatedAt(items);
      if (newestSeen === undefined || (newest !== null && (newestSeen === null || newest > newestSeen)))
        newestSeen = newest;
    });
  }, [client]);
}
