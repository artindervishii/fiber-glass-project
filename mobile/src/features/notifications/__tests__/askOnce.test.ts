import * as Notifications from 'expo-notifications';

import { markNotificationQuestionAnswered, shouldAskForNotifications } from '../askOnce';

const mockValues = new Map<string, string>();

jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn() }));
jest.mock('@/offline/snapshot', () => ({
  readUserValue: (userId: string, key: string) => mockValues.get(`${userId}:${key}`) ?? null,
  writeUserValue: (userId: string, key: string, value: string) =>
    void mockValues.set(`${userId}:${key}`, value),
}));

const permissions = jest.mocked(Notifications.getPermissionsAsync);

function systemSays(granted: boolean, canAskAgain: boolean) {
  permissions.mockResolvedValue({ granted, canAskAgain } as Notifications.NotificationPermissionsStatus);
}

beforeEach(() => {
  mockValues.clear();
  permissions.mockReset();
});

describe('shouldAskForNotifications', () => {
  it('asks a user who never answered while the system would still show its dialog', async () => {
    systemSays(false, true);
    await expect(shouldAskForNotifications('user-dardan')).resolves.toBe(true);
    // Asking is not answering: the next app start asks again until the user picks an answer.
    await expect(shouldAskForNotifications('user-dardan')).resolves.toBe(true);
  });

  it('stops asking once the user answered, whatever the answer was', async () => {
    systemSays(false, true);
    markNotificationQuestionAnswered('user-dardan');
    await expect(shouldAskForNotifications('user-dardan')).resolves.toBe(false);
    expect(permissions).not.toHaveBeenCalled();
    // Answers are per user: another account on the same phone is still asked.
    await expect(shouldAskForNotifications('user-lena')).resolves.toBe(true);
  });

  it('never asks when notifications are already allowed or the system no longer asks', async () => {
    systemSays(true, true);
    await expect(shouldAskForNotifications('user-arben')).resolves.toBe(false);
    systemSays(false, false);
    await expect(shouldAskForNotifications('user-lena')).resolves.toBe(false);
    // Remembered, so later starts skip reading the permission.
    permissions.mockClear();
    await expect(shouldAskForNotifications('user-arben')).resolves.toBe(false);
    await expect(shouldAskForNotifications('user-lena')).resolves.toBe(false);
    expect(permissions).not.toHaveBeenCalled();
  });
});
