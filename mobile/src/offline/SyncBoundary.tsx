import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { showToast } from '@/components';
import { setLogoutWarning, useSessionStore } from '@/features/auth';
import { currentAttendance, refreshLocalNotifications } from '@/features/attendance/actions';
import { handleAttendanceAction, parseAttendanceResponse } from '@/features/attendance/notificationActions';
import { ACTION_STOP, cancelReminders, hideOngoing } from '@/features/attendance/notifications';
import { useMyProfile } from '@/features/profile/api';
import { setEmployeeTimeZone } from '@/features/attendance/timeZone';

import { registerBackgroundTasks } from './backgroundTasks';
import { loadOfflineUser, setOnline, useOfflineStore } from './store';
import { activeUserId, onSyncFinished, requestSync, syncEngine } from './sync';

/** Background longer than this counts as "reopening" the app (Welcome back toast). */
const REOPEN_AFTER_MS = 30_000;
/** The ongoing notification's elapsed text is refreshed this often while the app runs. */
const ONGOING_REFRESH_MS = 60_000;

function welcomeBackIfRunning(userId: string, message: string): void {
  const state = currentAttendance(userId).state;
  if (state === 'WORKING' || state === 'ON_BREAK') {
    showToast({ message, tone: 'success', durationMs: 3000 });
  }
}

/**
 * The offline outbox and sync engine, mounted once in the root layout. Sync runs on sign-in and app
 * open, when the connection returns, on every return to the foreground, after each action (from the
 * action itself) and in a background task where the OS allows it.
 */
export function SyncBoundary({ children }: { children: ReactNode }) {
  const { t } = useTranslation('attendance');
  const { t: tSync } = useTranslation('sync');
  const status = useSessionStore((s) => s.status);
  const sessionUserId = useSessionStore((s) => s.user?.id ?? null);
  const userId = status === 'signedIn' || status === 'locked' ? sessionUserId : null;
  const unsentCount = useOfflineStore((s) => s.unsentCount);
  const profile = useMyProfile();
  const welcomed = useRef(false);

  useEffect(() => {
    setEmployeeTimeZone(profile.data?.timeZone);
  }, [profile.data?.timeZone]);

  // Sign-in, user switch and sign-out. Another user's rows are never loaded or sent.
  useEffect(() => {
    if (!userId) {
      syncEngine.cancelRetry();
      loadOfflineUser(null);
      setLogoutWarning('sync', null);
      void cancelReminders().catch((error: unknown) =>
        console.warn('Cancelling reminders failed', error instanceof Error ? error.name : 'unknown'),
      );
      void hideOngoing().catch((error: unknown) =>
        console.warn(
          'Hiding the ongoing notification failed',
          error instanceof Error ? error.name : 'unknown',
        ),
      );
      welcomed.current = false;
      return;
    }
    loadOfflineUser(userId);
    void registerBackgroundTasks();
    void refreshLocalNotifications(userId);
    if (!welcomed.current) {
      welcomed.current = true;
      welcomeBackIfRunning(userId, t('welcomeBack'));
    }
    void requestSync('appOpen');
  }, [userId, t]);

  // Unsent entries are listed in the logout confirmation (S5's hook point).
  useEffect(() => {
    if (!userId) return;
    setLogoutWarning('sync', unsentCount > 0 ? tSync('logout.unsynced', { count: unsentCount }) : null);
  }, [userId, unsentCount, tSync]);

  // Connection back → send.
  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      const wasOnline = useOfflineStore.getState().online;
      setOnline(online);
      if (online && !wasOnline) void requestSync('reconnect');
    });
  }, []);

  // Foreground → send, refresh notifications, greet when reopened during a session.
  useEffect(() => {
    let backgroundSince: number | null = null;
    const subscription = AppState.addEventListener('change', (next) => {
      const id = activeUserId();
      if (next === 'background') {
        backgroundSince = Date.now();
        if (id) void refreshLocalNotifications(id);
        return;
      }
      if (next !== 'active' || !id) return;
      const away = backgroundSince === null ? 0 : Date.now() - backgroundSince;
      backgroundSince = null;
      if (away >= REOPEN_AFTER_MS) welcomeBackIfRunning(id, t('welcomeBack'));
      void refreshLocalNotifications(id);
      void requestSync('foreground');
    });
    return () => subscription.remove();
  }, [t]);

  // The ongoing notification shows the time worked; keep it current while the app runs.
  useEffect(() => {
    if (!userId) return;
    const timer = setInterval(() => void refreshLocalNotifications(userId), ONGOING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [userId]);

  // "Back online" after waiting entries went out; entries the server questioned link to Sync status.
  useEffect(
    () =>
      onSyncFinished(({ outcome, previous, reason }) => {
        if (outcome.kind !== 'done') return;
        const wasStuck =
          previous?.kind === 'offline' || previous?.kind === 'failed' || reason === 'reconnect';
        if (wasStuck && outcome.synced > 0) {
          showToast({
            message: tSync('toast.backOnline', { count: outcome.synced }),
            tone: 'success',
            position: 'bottom',
          });
        }
        const questioned = outcome.rejected + outcome.needsReview;
        if (questioned > 0) {
          showToast({
            message: tSync('toast.needsAttention', { count: questioned }),
            tone: 'error',
            position: 'bottom',
            action: { label: tSync('toast.view'), onPress: () => router.push('/sync') },
          });
        }
      }),
    [tSync],
  );

  // Our local notifications (data.source 'attendance'): Break / Resume / Stop, and a plain tap opens
  // Home. The notifications feature's tap listener leaves these to us.
  useEffect(() => {
    const onResponse = (response: Notifications.NotificationResponse, replayed = false) => {
      const parsed = parseAttendanceResponse(response);
      if (!parsed) return;
      if (parsed.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
        if (!replayed) router.navigate('/');
        return;
      }
      void handleAttendanceAction(parsed, activeUserId()).then((handled) => {
        // Stop always brings Home forward: the background task may have taken the press first. A
        // replayed old response only does so when it was new to us.
        if (parsed.actionIdentifier === ACTION_STOP && (handled || !replayed)) router.navigate('/');
      });
    };
    const subscription = Notifications.addNotificationResponseReceivedListener((response) =>
      onResponse(response),
    );
    const last = Notifications.getLastNotificationResponse();
    if (last) onResponse(last, true);
    return () => subscription.remove();
  }, [userId]);

  return <>{children}</>;
}
