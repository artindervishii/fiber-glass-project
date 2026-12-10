import * as Notifications from 'expo-notifications';

/**
 * Work reminders: pushes the server sends at the start and end of the worker's scheduled shift ("Time to start
 * work", "Still clocked in"), so they arrive with the app closed. They never appear in the notification centre.
 * Payload (contract with the backend): `{ type: 'WORK_REMINDER', reminder: <kind>, screen: 'HOME', date }`; a tap
 * opens Home like any `screen: 'HOME'` push. They ring on their own Android channel, which workers can turn off in
 * the system settings (or in Profile › Notifications).
 */

export const WORK_REMINDER_TYPE = 'WORK_REMINDER';
export const WORK_REMINDERS_CHANNEL_ID = 'work-reminders';

export type WorkReminderKind = 'CLOCK_IN' | 'CLOCK_IN_FOLLOW_UP' | 'CLOCK_OUT' | 'CLOCK_OUT_FOLLOW_UP';

const KINDS: readonly WorkReminderKind[] = [
  'CLOCK_IN',
  'CLOCK_IN_FOLLOW_UP',
  'CLOCK_OUT',
  'CLOCK_OUT_FOLLOW_UP',
];

/** The reminder a push's `data` carries; null for every other notification. */
export function workReminderKind(data: unknown): WorkReminderKind | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.type !== WORK_REMINDER_TYPE) return null;
  const kind = record.reminder;
  return typeof kind === 'string' && (KINDS as readonly string[]).includes(kind)
    ? (kind as WorkReminderKind)
    : null;
}

export function isWorkReminder(data: unknown): boolean {
  return workReminderKind(data) !== null;
}

/** Clock-in reminders are stale once the worker works; clock-out reminders once they stopped. */
function staleWhen(working: boolean, kind: WorkReminderKind): boolean {
  return working
    ? kind === 'CLOCK_IN' || kind === 'CLOCK_IN_FOLLOW_UP'
    : kind === 'CLOCK_OUT' || kind === 'CLOCK_OUT_FOLLOW_UP';
}

/**
 * Takes work reminders the worker has already acted on out of the tray: "Time to start work" once they work (also
 * after starting offline, before the server knows), "Time to finish work" once they stopped. Never throws.
 */
export async function dismissStaleWorkReminders(working: boolean): Promise<void> {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const stale = presented.filter((notification) => {
      const kind = workReminderKind(notification.request.content.data);
      return kind !== null && staleWhen(working, kind);
    });
    await Promise.all(
      stale.map((notification) => Notifications.dismissNotificationAsync(notification.request.identifier)),
    );
  } catch (error) {
    // Only the tray stays as it is; the reminder itself is harmless.
    console.warn('Clearing work reminders failed', error instanceof Error ? error.name : 'unknown');
  }
}
