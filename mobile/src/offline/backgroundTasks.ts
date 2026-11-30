import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { registerSessionWithApi } from '@/features/auth';
import { readCachedUser } from '@/features/auth/secureStorage';
import { handleAttendanceAction, parseAttendanceResponse } from '@/features/attendance/notificationActions';

import { loadOfflineUser, useOfflineStore } from './store';
import { activeUserId, syncEngine } from './sync';

/**
 * Tasks the OS may run with the app in the background or not running at all. They are defined at
 * module load (TaskManager requires it) and registered once the user is signed in.
 */

export const BACKGROUND_SYNC_TASK = 'attendance-background-sync';
export const NOTIFICATION_ACTION_TASK = 'attendance-notification-action';

/** Signed in in this process, or the cached user of the last session when started in the background. */
async function backgroundUserId(): Promise<string | null> {
  const active = activeUserId();
  if (active) return active;
  const cached = await readCachedUser();
  return cached?.id ?? null;
}

if (!TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK)) {
  TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
    try {
      const userId = await backgroundUserId();
      if (!userId) return BackgroundTask.BackgroundTaskResult.Success;
      registerSessionWithApi();
      if (useOfflineStore.getState().userId !== userId) loadOfflineUser(userId);
      await syncEngine.sync(userId, 'background');
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      console.warn('Background attendance sync failed', error instanceof Error ? error.name : 'unknown');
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
    const parsed = parseAttendanceResponse(data);
    if (!parsed) return;
    try {
      await handleAttendanceAction(parsed, await backgroundUserId());
    } catch (failure) {
      console.warn('Notification action failed', failure instanceof Error ? failure.name : 'unknown');
    }
  });
}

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
    console.warn('Registering background tasks failed', error instanceof Error ? error.name : 'unknown');
  }
}
