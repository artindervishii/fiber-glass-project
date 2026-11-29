import { computeApiBaseUrl } from '../config';

describe('computeApiBaseUrl', () => {
  it('prefers EXPO_PUBLIC_API_URL and trims trailing slashes', () => {
    expect(
      computeApiBaseUrl({
        envUrl: 'https://api.example.com/',
        hostUri: '192.168.1.5:8081',
        platform: 'ios',
        isPhysicalDevice: true,
      }),
    ).toBe('https://api.example.com');
  });

  it('uses 10.0.2.2 on the Android emulator', () => {
    expect(
      computeApiBaseUrl({
        envUrl: '',
        hostUri: '192.168.1.5:8081',
        platform: 'android',
        isPhysicalDevice: false,
      }),
    ).toBe('http://10.0.2.2:8080');
  });

  it('uses the dev server host on physical devices and the iOS simulator', () => {
    expect(
      computeApiBaseUrl({
        envUrl: undefined,
        hostUri: '192.168.1.5:8081',
        platform: 'android',
        isPhysicalDevice: true,
      }),
    ).toBe('http://192.168.1.5:8080');
    expect(
      computeApiBaseUrl({
        envUrl: undefined,
        hostUri: 'localhost:8081',
        platform: 'ios',
        isPhysicalDevice: false,
      }),
    ).toBe('http://localhost:8080');
  });

  it('returns null when there is nothing to derive from', () => {
    expect(
      computeApiBaseUrl({ envUrl: undefined, hostUri: undefined, platform: 'ios', isPhysicalDevice: true }),
    ).toBeNull();
  });
});
