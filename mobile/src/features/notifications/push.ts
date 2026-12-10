import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { t } from 'i18next';
import { Platform } from 'react-native';

import { api, toApiError, unwrap } from '@/api';
import { getDeviceId } from '@/features/auth';

import { isWorkReminder, WORK_REMINDERS_CHANNEL_ID } from './workReminders';

/**
 * Push registration. The device is registered with `PUT /me/devices/{deviceId}` whenever notifications
 * are allowed (on sign-in, on returning to the app, right after the permission is granted) and removed
 * on logout. Push text is generic by contract; details only appear inside the app.
 */

export const ANDROID_CHANNEL_ID = 'default';
/** Pushes without sound (Important announcements) come on this channel; from Android 8 the channel decides. */
export const ANDROID_QUIET_CHANNEL_ID = 'quiet';
const REGISTRATION_KEY = 'notifications.registration';
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type PushPermission = 'granted' | 'denied' | 'undetermined';

interface StoredRegistration {
  userId: string;
  pushToken: string | null;
  appVersion: string;
  at: number;
}

function appVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';
}

function readRegistration(): StoredRegistration | null {
  const raw = Storage.getItemSync(REGISTRATION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredRegistration;
  } catch {
    // A corrupt entry only means the next registration is not skipped.
    Storage.removeItemSync(REGISTRATION_KEY);
    return null;
  }
}

export interface Presentation {
  shouldShowBanner: boolean;
  shouldShowList: boolean;
  shouldPlaySound: boolean;
  shouldSetBadge: boolean;
}

/**
 * How a notification shows while the app is open. Attendance's local notifications (contract with
 * Home: `data.source === 'attendance'`) stay quiet when they are the ongoing "Working / On break"
 * notice and alert for reminders, and so do the server's work reminders (clock in / clock out); other
 * pushes show as a banner without badge, with sound only for Urgent announcements (`data.priority`).
 */
export function presentationFor(data: unknown): Presentation {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  if (record.source === 'attendance' && record.presentation === 'ongoing') {
    return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
  }
  if ((record.source === 'attendance' && record.presentation === 'reminder') || isWorkReminder(record)) {
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
  }
  return {
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: record.priority === 'URGENT',
    shouldSetBadge: false,
  };
}

/** The app's only notification handler. */
export function configureForegroundPresentation(): void {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => presentationFor(notification.request.content.data),
  });
}

/**
 * Android needs its channels before the first notification; their names show in the system settings.
 * `default` rings (Urgent announcements, decisions); `quiet` pops up the same way without sound or
 * vibration (Important announcements); `work-reminders` rings for the clock-in and clock-out reminders
 * of the worker's schedule, so they can be turned off on their own.
 */
export async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: t('notifications:channel.name'),
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    showBadge: true,
  });
  await Notifications.setNotificationChannelAsync(ANDROID_QUIET_CHANNEL_ID, {
    name: t('notifications:channel.quietName'),
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    showBadge: true,
    sound: null,
    enableVibrate: false,
  });
  await Notifications.setNotificationChannelAsync(WORK_REMINDERS_CHANNEL_ID, {
    name: t('notifications:channel.workRemindersName'),
    description: t('notifications:channel.workRemindersDescription'),
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    showBadge: false,
  });
}

export async function getPushPermission(): Promise<{ status: PushPermission; canAskAgain: boolean }> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  return { status: status as PushPermission, canAskAgain };
}

/**
 * Expo push token for this install. Needs the EAS project ID (`extra.eas.projectId`) and, on Android,
 * Firebase credentials in the build; without them the device is registered with no token.
 */
async function getPushToken(): Promise<string | null> {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (error) {
    console.warn('Push token unavailable', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}

/**
 * Registers this device for the signed-in user when notifications are allowed. Skipped when the same
 * user, token and app version were registered in the last week. Returns whether a request was sent.
 */
export async function registerDeviceIfPermitted(userId: string, { force = false } = {}): Promise<boolean> {
  const { status } = await getPushPermission();
  if (status !== 'granted') return false;
  await ensureAndroidChannels();
  const pushToken = await getPushToken();
  const version = appVersion();
  const previous = readRegistration();
  const fresh =
    previous &&
    previous.userId === userId &&
    previous.pushToken === pushToken &&
    previous.appVersion === version &&
    Date.now() - previous.at < REFRESH_AFTER_MS;
  if (fresh && !force) return false;

  const deviceId = await getDeviceId();
  await unwrap(
    api.PUT('/api/v1/me/devices/{deviceId}', {
      params: { path: { deviceId } },
      body: {
        platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        appVersion: version,
        ...(pushToken ? { pushToken } : {}),
      },
    }),
  );
  const stored: StoredRegistration = { userId, pushToken, appVersion: version, at: Date.now() };
  Storage.setItemSync(REGISTRATION_KEY, JSON.stringify(stored));
  return true;
}

/** Asks for permission (the system dialog), then registers. Resolves whether notifications are on. */
export async function requestPushPermission(userId: string): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return false;
  try {
    await registerDeviceIfPermitted(userId, { force: true });
  } catch (error) {
    // Allowed but not registered yet (offline): the next sign-in or app start registers again.
    console.warn('Device registration failed', toApiError(error).kind);
  }
  return true;
}

/**
 * Forgets the local registration record on sign-out. The server drops this device's registration
 * when the refresh token is revoked (`/auth/logout`), and the next user registers anew.
 */
export function forgetRegistration(): void {
  Storage.removeItemSync(REGISTRATION_KEY);
}
