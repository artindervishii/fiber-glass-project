import { Platform } from 'react-native';

import { i18next, initI18n } from '@/i18n';

import { ANDROID_CHANNEL_ID, ANDROID_QUIET_CHANNEL_ID, ensureAndroidChannels } from '../push';
import { WORK_REMINDERS_CHANNEL_ID } from '../workReminders';

const mockSetChannel = jest.fn(async (_id: string, _config: Record<string, unknown>) => undefined);

jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: (id: string, config: Record<string, unknown>) => mockSetChannel(id, config),
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 0, PUBLIC: 1 },
}));
jest.mock('@/features/auth', () => ({ getDeviceId: async () => 'device-1' }));

beforeEach(async () => {
  mockSetChannel.mockClear();
  initI18n('en');
  await i18next.changeLanguage('en');
});

describe('Android notification channels', () => {
  it('creates the ringing default channel, a quiet one without sound and one for work reminders', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await ensureAndroidChannels();

    expect(mockSetChannel.mock.calls.map(([id]) => id)).toEqual([
      ANDROID_CHANNEL_ID,
      ANDROID_QUIET_CHANNEL_ID,
      WORK_REMINDERS_CHANNEL_ID,
    ]);
    expect(ANDROID_QUIET_CHANNEL_ID).toBe('quiet');
    // The backend sends work reminders on this channel id (PushKind.WORK_REMINDERS_CHANNEL).
    expect(WORK_REMINDERS_CHANNEL_ID).toBe('work-reminders');
    const [ringing, quiet, workReminders] = mockSetChannel.mock.calls.map(([, config]) => config);
    expect(ringing).toEqual({ name: 'Updates', importance: 4, lockscreenVisibility: 0, showBadge: true });
    expect(quiet).toEqual({
      name: 'Silent updates',
      importance: 4,
      lockscreenVisibility: 0,
      showBadge: true,
      sound: null,
      enableVibrate: false,
    });
    // Rings like the default channel; the generic text may show on the lock screen.
    expect(workReminders).toEqual({
      name: 'Work reminders',
      description: expect.any(String),
      importance: 4,
      lockscreenVisibility: 1,
      showBadge: false,
    });
  });

  it('names the channels in the app language', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await i18next.changeLanguage('de');
    await ensureAndroidChannels();
    expect(mockSetChannel).toHaveBeenCalledWith(
      'quiet',
      expect.objectContaining({ name: 'Stille Neuigkeiten' }),
    );
    expect(mockSetChannel).toHaveBeenCalledWith(
      'work-reminders',
      expect.objectContaining({ name: 'Arbeitszeit-Erinnerungen' }),
    );
  });

  it('creates nothing on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await ensureAndroidChannels();
    expect(mockSetChannel).not.toHaveBeenCalled();
  });
});
