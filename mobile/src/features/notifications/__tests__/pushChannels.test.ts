import { Platform } from 'react-native';

import { i18next, initI18n } from '@/i18n';

import { ANDROID_CHANNEL_ID, ANDROID_QUIET_CHANNEL_ID, ensureAndroidChannels } from '../push';

const mockSetChannel = jest.fn(async (_id: string, _config: Record<string, unknown>) => undefined);

jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: (id: string, config: Record<string, unknown>) => mockSetChannel(id, config),
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 0 },
}));
jest.mock('@/features/auth', () => ({ getDeviceId: async () => 'device-1' }));

beforeEach(async () => {
  mockSetChannel.mockClear();
  initI18n('en');
  await i18next.changeLanguage('en');
});

describe('Android notification channels', () => {
  it('creates the ringing default channel and a quiet one that pops up the same way without sound', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await ensureAndroidChannels();

    expect(mockSetChannel.mock.calls.map(([id]) => id)).toEqual([
      ANDROID_CHANNEL_ID,
      ANDROID_QUIET_CHANNEL_ID,
    ]);
    expect(ANDROID_QUIET_CHANNEL_ID).toBe('quiet');
    const [ringing, quiet] = mockSetChannel.mock.calls.map(([, config]) => config);
    expect(ringing).toEqual({ name: 'Updates', importance: 4, lockscreenVisibility: 0, showBadge: true });
    expect(quiet).toEqual({
      name: 'Silent updates',
      importance: 4,
      lockscreenVisibility: 0,
      showBadge: true,
      sound: null,
      enableVibrate: false,
    });
  });

  it('names the quiet channel in the app language', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await i18next.changeLanguage('de');
    await ensureAndroidChannels();
    expect(mockSetChannel).toHaveBeenCalledWith(
      'quiet',
      expect.objectContaining({ name: 'Stille Neuigkeiten' }),
    );
  });

  it('creates nothing on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await ensureAndroidChannels();
    expect(mockSetChannel).not.toHaveBeenCalled();
  });
});
