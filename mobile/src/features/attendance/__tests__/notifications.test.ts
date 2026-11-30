import * as Notifications from 'expo-notifications';

import type { Reminder } from '../flags';
import { scheduleReminders } from '../notifications';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { LOW: 2, HIGH: 4 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  dismissNotificationAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
}));
jest.mock('i18next', () => ({ t: (key: string) => key }));
jest.mock('@/offline/snapshot', () => ({ readUserValue: jest.fn(), writeUserValue: jest.fn() }));

const cancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);
const dismiss = jest.mocked(Notifications.dismissNotificationAsync);
const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
const permissions = jest.mocked(Notifications.getPermissionsAsync);

const NOW = Date.parse('2026-11-30T22:24:05Z');
const reminder = (kind: Reminder['kind'], offsetMinutes: number, minutes = 30): Reminder => ({
  kind,
  atDeviceMs: NOW + offsetMinutes * 60_000,
  minutes,
});

beforeEach(() => {
  cancel.mockClear();
  dismiss.mockClear();
  schedule.mockClear();
  permissions.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  } as Notifications.NotificationPermissionsStatus);
});

describe('scheduleReminders', () => {
  it('leaves a due reminder alone, schedules upcoming ones and cancels the rest', async () => {
    await scheduleReminders(
      'user-arben',
      [reminder('breakDue', -1), reminder('longBreakDue', 528, 45), reminder('limitCheck', 588, 600)],
      NOW,
    );

    // The break reminder's time passed a minute ago; Android may not have shown it yet.
    expect(cancel.mock.calls.map(([id]) => id)).toEqual(['attendance-reminder-nearLimit']);
    expect(dismiss.mock.calls.map(([id]) => id)).toEqual(['attendance-reminder-nearLimit']);
    expect(schedule.mock.calls.map(([request]) => request.identifier)).toEqual([
      'attendance-reminder-longBreakDue',
      'attendance-reminder-limitCheck',
    ]);
    expect(schedule.mock.calls[0]?.[0]).toMatchObject({
      content: {
        data: { source: 'attendance', presentation: 'reminder', kind: 'longBreakDue', userId: 'user-arben' },
      },
      trigger: { date: NOW + 528 * 60_000, channelId: 'attendance-reminders' },
    });
  });

  it('cancels and removes every reminder when none applies (break, stop)', async () => {
    await scheduleReminders('user-arben', [], NOW);

    expect(cancel.mock.calls.map(([id]) => id)).toEqual([
      'attendance-reminder-breakDue',
      'attendance-reminder-longBreakDue',
      'attendance-reminder-nearLimit',
      'attendance-reminder-limitCheck',
    ]);
    // A "Still working?" already shown leaves the shade once it was answered or work stopped.
    expect(dismiss).toHaveBeenCalledWith('attendance-reminder-limitCheck');
    expect(schedule).not.toHaveBeenCalled();
  });

  it('schedules nothing without notification permission', async () => {
    permissions.mockResolvedValue({
      granted: false,
      canAskAgain: true,
    } as Notifications.NotificationPermissionsStatus);

    await scheduleReminders('user-arben', [reminder('breakDue', 30)], NOW);

    expect(schedule).not.toHaveBeenCalled();
  });
});
