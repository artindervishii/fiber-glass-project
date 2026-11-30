import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { t } from 'i18next';
import { Platform } from 'react-native';

import { formatDuration, formatTime } from '@/i18n/format';
import { readUserValue, writeUserValue } from '@/offline/snapshot';

import type { DerivedAttendance, LiveTotals } from './derive';
import type { Reminder, ReminderKind } from './flags';

/**
 * Local notifications of time tracking: reminders computed from the rules (break due, near limit,
 * limit check) and, on Android, the ongoing "Working / On break" notification with actions.
 * Texts stay neutral; nothing personal or medical goes into a notification.
 */

export const NOTIFICATION_SOURCE = 'attendance';
export const ONGOING_ID = 'attendance-ongoing';
const REMINDER_CHANNEL = 'attendance-reminders';
/** Low importance ("Time tracking"): no sound, no heads-up; actions show when expanded. */
const ONGOING_CHANNEL = 'attendance-ongoing';
export const CATEGORY_WORKING = 'attendance-working';
export const CATEGORY_ON_BREAK = 'attendance-on-break';
export const ACTION_BREAK = 'ATTENDANCE_BREAK';
export const ACTION_RESUME = 'ATTENDANCE_RESUME';
export const ACTION_STOP = 'ATTENDANCE_STOP';
const REMINDER_KINDS: ReminderKind[] = ['breakDue', 'longBreakDue', 'nearLimit', 'limitCheck'];
const ASKED_KEY = 'notifications.askedAtFirstStart';

/**
 * Data on every local notification of this feature. `source` and `presentation` are the contract with
 * the notifications feature's single foreground handler (ongoing: list only; reminder: banner, list
 * and sound) and its tap listener, which leaves `source: 'attendance'` to us.
 */
export interface AttendanceNotificationData {
  source: typeof NOTIFICATION_SOURCE;
  presentation: 'ongoing' | 'reminder';
  kind: 'ongoing' | ReminderKind;
  /** Local user the notification belongs to; actions are ignored for anyone else. */
  userId: string;
  [key: string]: unknown;
}

function reminderId(kind: ReminderKind): string {
  return `attendance-reminder-${kind}`;
}

export function isAttendanceNotification(data: unknown): data is AttendanceNotificationData {
  return (
    typeof data === 'object' && data !== null && (data as { source?: unknown }).source === NOTIFICATION_SOURCE
  );
}

let channelsReady: Promise<void> | null = null;

/** Android channels and the action categories; idempotent. */
export function prepareAttendanceNotifications(): Promise<void> {
  if (!channelsReady) {
    channelsReady = (async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
          name: t('attendance:notifications.channelReminders'),
          importance: AndroidImportance.HIGH,
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        });
        await Notifications.setNotificationChannelAsync(ONGOING_CHANNEL, {
          name: t('attendance:notifications.channelOngoing'),
          importance: AndroidImportance.LOW,
          sound: null,
          enableVibrate: false,
          showBadge: false,
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        });
      }
      await Notifications.setNotificationCategoryAsync(CATEGORY_WORKING, [
        {
          identifier: ACTION_BREAK,
          buttonTitle: t('attendance:notifications.actionBreak'),
          options: { opensAppToForeground: false },
        },
        {
          identifier: ACTION_STOP,
          buttonTitle: t('attendance:notifications.actionStop'),
          options: { opensAppToForeground: true },
        },
      ]);
      await Notifications.setNotificationCategoryAsync(CATEGORY_ON_BREAK, [
        {
          identifier: ACTION_RESUME,
          buttonTitle: t('attendance:notifications.actionResume'),
          options: { opensAppToForeground: false },
        },
        {
          identifier: ACTION_STOP,
          buttonTitle: t('attendance:notifications.actionStop'),
          options: { opensAppToForeground: true },
        },
      ]);
    })().catch((error: unknown) => {
      channelsReady = null;
      throw error;
    });
  }
  return channelsReady;
}

async function notificationsAllowed(): Promise<boolean> {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted;
}

/**
 * At the first Start Work: true when the app should explain and ask (never asked, system still
 * allows asking). Marks the question as asked so it comes once.
 */
export async function shouldAskForNotifications(userId: string): Promise<boolean> {
  if (readUserValue(userId, ASKED_KEY)) return false;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted || !permission.canAskAgain) {
    writeUserValue(userId, ASKED_KEY, '1');
    return false;
  }
  return true;
}

export function markNotificationQuestionAnswered(userId: string): void {
  writeUserValue(userId, ASKED_KEY, '1');
}

function reminderContent(reminder: Reminder, userId: string): Notifications.NotificationContentInput {
  const data: AttendanceNotificationData = {
    source: NOTIFICATION_SOURCE,
    presentation: 'reminder',
    kind: reminder.kind,
    userId,
  };
  switch (reminder.kind) {
    case 'breakDue':
    case 'longBreakDue':
      return {
        title: t('attendance:notifications.breakDueTitle'),
        body: t('attendance:notifications.breakDueBody', { minutes: reminder.minutes }),
        data,
      };
    case 'nearLimit':
      return {
        title: t('attendance:notifications.nearLimitTitle', { minutes: reminder.minutes }),
        body: t('attendance:notifications.nearLimitBody'),
        data,
      };
    case 'limitCheck':
      return {
        title: t('attendance:notifications.limitCheckTitle'),
        body: t('attendance:notifications.limitCheckBody', {
          duration: formatDuration(reminder.minutes),
        }),
        data,
      };
  }
}

/**
 * Brings the scheduled reminders in line with `reminders`, the ones that still apply: reminders that no
 * longer apply are cancelled and taken out of the notification shade (a "Still working?" already
 * answered, a break reminder once on break), upcoming ones are (re)scheduled. One whose time has passed is left as it
 * is: Android delivers inexact alarms late, and cancelling it would drop a reminder not yet shown.
 * They fire with the app closed; break, resume and stop call this again.
 */
export async function scheduleReminders(
  userId: string,
  reminders: readonly Reminder[],
  nowMs: number,
): Promise<void> {
  const applicable = new Set(reminders.map((r) => r.kind));
  for (const kind of REMINDER_KINDS) {
    if (!applicable.has(kind)) await removeReminder(kind);
  }
  const upcoming = reminders.filter((r) => r.atDeviceMs > nowMs);
  if (upcoming.length === 0 || !(await notificationsAllowed())) return;
  await prepareAttendanceNotifications();
  for (const reminder of upcoming) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminderId(reminder.kind),
      content: reminderContent(reminder, userId),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.atDeviceMs,
        channelId: REMINDER_CHANNEL,
      },
    });
  }
}

/** Cancels every reminder and removes any shown one (sign-out, nobody signed in). */
export async function cancelReminders(): Promise<void> {
  for (const kind of REMINDER_KINDS) await removeReminder(kind);
}

async function removeReminder(kind: ReminderKind): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(reminderId(kind));
  await Notifications.dismissNotificationAsync(reminderId(kind));
}

export interface OngoingContent {
  state: 'WORKING' | 'ON_BREAK';
  title: string;
  body: string;
}

/** Text of the ongoing notification ("Working · since 07:12" / "4:02 h today · Lot 3"). */
export function ongoingContent(
  derived: DerivedAttendance,
  totals: LiveTotals,
  timeZone: string,
): OngoingContent | null {
  const session = derived.session;
  if (!session || derived.state === 'NOT_WORKING') return null;
  const site = session.jobSite?.name;
  if (derived.state === 'ON_BREAK') {
    const since = totals.currentBreakStartMs ?? session.startMs;
    return {
      state: 'ON_BREAK',
      title: t('attendance:notifications.ongoingBreakTitle', { time: formatTime(since, timeZone) }),
      body: t('attendance:notifications.ongoingBreakBody', {
        worked: formatDuration(totals.workedTodaySec / 60),
      }),
    };
  }
  return {
    state: 'WORKING',
    title: t('attendance:notifications.ongoingWorkingTitle', {
      time: formatTime(session.startMs, timeZone),
    }),
    body: site
      ? t('attendance:notifications.ongoingWorkingBodySite', {
          worked: formatDuration(totals.workedTodaySec / 60),
          site,
        })
      : t('attendance:notifications.ongoingWorkingBody', {
          worked: formatDuration(totals.workedTodaySec / 60),
        }),
  };
}

let lastOngoingKey: string | null = null;

/** Shows or updates the Android ongoing notification. iOS has no lock-screen surface yet. */
export async function showOngoing(userId: string, content: OngoingContent): Promise<void> {
  if (Platform.OS !== 'android') return;
  const key = `${userId}|${content.state}|${content.title}|${content.body}`;
  if (key === lastOngoingKey) return;
  if (!(await notificationsAllowed())) return;
  await prepareAttendanceNotifications();
  const data: AttendanceNotificationData = {
    source: NOTIFICATION_SOURCE,
    presentation: 'ongoing',
    kind: 'ongoing',
    userId,
    state: content.state,
  };
  await Notifications.scheduleNotificationAsync({
    identifier: ONGOING_ID,
    content: {
      title: content.title,
      body: content.body,
      data,
      sticky: true,
      autoDismiss: false,
      sound: false,
      categoryIdentifier: content.state === 'WORKING' ? CATEGORY_WORKING : CATEGORY_ON_BREAK,
    },
    trigger: { channelId: ONGOING_CHANNEL },
  });
  lastOngoingKey = key;
}

export async function hideOngoing(): Promise<void> {
  lastOngoingKey = null;
  if (Platform.OS !== 'android') return;
  await Notifications.dismissNotificationAsync(ONGOING_ID);
}
