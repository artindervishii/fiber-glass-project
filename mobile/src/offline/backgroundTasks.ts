import NetInfo from '@react-native-community/netinfo';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { MOCKS_ENABLED } from '@/api/config';
import { refreshLocalNotifications } from '@/features/attendance/actions';
import {
  BACKGROUND_ACTIONS,
  handleAttendanceAction,
  notePress,
  parseAttendanceResponse,
  type ParsedAction,
} from '@/features/attendance/notificationActions';
import { cancelReminders, hideOngoing } from '@/features/attendance/notifications';
import { setEmployeeTimeZone } from '@/features/attendance/timeZone';
import { readCachedUser, readRefreshToken } from '@/features/auth/secureStorage';
import { registerSessionWithApi, useSessionStore } from '@/features/auth/session';
import { readCachedProfile } from '@/features/profile/profileCache';
import { initI18n } from '@/i18n';

import {
  createSerialQueue,
  runBackgroundSync,
  runNotificationAction,
  runPendingAction,
  type BackgroundContext,
} from './backgroundHandlers';
import { loadOfflineUser, setOnline, useOfflineStore } from './store';
import { activeUserId, setBackgroundUser, syncEngine } from './sync';

/**
 * Tasks the OS may run with the app in the background or not running at all. `index.ts` imports this
 * file before the router, so the definitions exist in a headless start. Keep its imports free of
 * screens and components: only storage, the outbox, the API client and auth token access.
 */

export const BACKGROUND_SYNC_TASK = 'attendance-background-sync';
export const NOTIFICATION_ACTION_TASK = 'attendance-notification-action';

function warn(message: string, error: unknown): void {
  console.warn(message, error instanceof Error ? error.name : 'unknown');
}

/**
 * Signed in = a refresh token and the cached user in secure storage. When the app's session already
 * booted in this runtime it must agree (a sign-out in progress wins).
 */
async function readSignedInUserId(): Promise<string | null> {
  const [user, token] = await Promise.all([readCachedUser(), readRefreshToken()]);
  if (!user || !token) return null;
  if (useSessionStore.getState().status !== 'booting' && activeUserId() !== user.id) return null;
  return user.id;
}

let mocksRegistered = false;

async function prepare(userId: string): Promise<void> {
  initI18n();
  registerSessionWithApi();
  setBackgroundUser(userId);
  if (MOCKS_ENABLED && !mocksRegistered) {
    mocksRegistered = true;
    // Dev only: the root layout registers mocks, but a headless start never loads it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { registerMocks } = require('@/api/mocks') as typeof import('@/api/mocks');
    type AttendanceMocks = typeof import('@/features/attendance/mocks');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const attendanceMocks = require('@/features/attendance/mocks') as AttendanceMocks;
    registerMocks(attendanceMocks.default);
  }
  const profile = await readCachedProfile(userId).catch((error: unknown) => {
    warn('Reading the cached profile failed', error);
    return null;
  });
  if (profile?.timeZone) setEmployeeTimeZone(profile.timeZone);
  const network = await NetInfo.fetch();
  setOnline(network.isConnected !== false && network.isInternetReachable !== false);
  if (useOfflineStore.getState().userId !== userId) loadOfflineUser(userId);
}

function parseAction(payload: unknown): ParsedAction | null {
  const parsed = parseAttendanceResponse(payload);
  if (parsed) notePress(parsed.key);
  return parsed;
}

/**
 * The last notification response this runtime received, when it is a Break or Resume press. After a
 * press with the app not running it is the press that started the runtime: Android delivers it here
 * even when the press's own task is lost (seen when the periodic sync started at the same moment).
 */
function pendingAction(): ParsedAction | null {
  let response: unknown;
  try {
    response = Notifications.getLastNotificationResponse();
  } catch (error) {
    warn('Reading the last notification response failed', error);
    return null;
  }
  const parsed = parseAction(response);
  return parsed && BACKGROUND_ACTIONS.includes(parsed.actionIdentifier) ? parsed : null;
}

export const backgroundContext: BackgroundContext = {
  readSignedInUserId,
  prepare,
  sync: (userId) => syncEngine.sync(userId, 'background'),
  clearNotifications: async () => {
    await Promise.all([hideOngoing(), cancelReminders()]);
  },
  refreshNotifications: (userId) => refreshLocalNotifications(userId),
  parseAction,
  pendingAction,
  handleAction: handleAttendanceAction,
  serial: createSerialQueue(),
};

if (!TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK)) {
  TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
    try {
      await runBackgroundSync(backgroundContext);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      warn('Background attendance sync failed', error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

if (!TaskManager.isTaskDefined(NOTIFICATION_ACTION_TASK)) {
  TaskManager.defineTask(NOTIFICATION_ACTION_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('Notification action task error', error.code);
      return;
    }
    try {
      await runNotificationAction(data, backgroundContext);
    } catch (failure) {
      warn('Notification action failed', failure);
    }
  });
}

// A press that started this runtime is handled as soon as JS is up, even if its task never comes.
runPendingAction(backgroundContext).catch((error: unknown) => warn('Handling a pending press failed', error));

let registered = false;

/** Registers both tasks (idempotent). Background sync runs when the OS allows, at most every 15 min. */
export async function registerBackgroundTasks(): Promise<void> {
  if (registered) return;
  registered = true;
  try {
    await Notifications.registerTaskAsync(NOTIFICATION_ACTION_TASK);
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Available) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, { minimumInterval: 15 });
    }
  } catch (error) {
    registered = false;
    warn('Registering background tasks failed', error);
  }
}
