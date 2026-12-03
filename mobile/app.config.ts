import type { ConfigContext, ExpoConfig } from 'expo/config';

// Brand colours used by native resources (splash, notification accent). They mirror
// design/tokens.json (Background/App, Brand/Navy, Brand/Fiber Cyan); app code reads tokens instead.
const SPLASH_LIGHT = '#0B1426';
const SPLASH_DARK = '#0B1120';
const NOTIFICATION_ACCENT = '#00C2E8';

const APP_ID = 'com.fiberglassaa.app';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'fiberglass-aa',
  slug: 'fiberglass-aa',
  scheme: 'fiberglassaa',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      backgroundColor: SPLASH_LIGHT,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.POST_NOTIFICATIONS',
      // Break, near-limit and "Still working?" reminders fire on time instead of up to hours late. Granted by
      // default on Android 12–13; on 14+ the user grants it, and without it reminders fall back to inexact.
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.CAMERA',
    ],
    // Attendance captures location only at start and stop: never in the background.
    blockedPermissions: ['android.permission.ACCESS_BACKGROUND_LOCATION', 'android.permission.RECORD_AUDIO'],
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    'expo-secure-store',
    'expo-sqlite',
    'expo-font',
    'expo-background-task',
    './plugins/withAndroidShortObjectPaths',
    // A server that never answers the connection fails after this instead of the whole request
    // timeout (src/api/client.ts). Generous enough for a weak signal on site: a lost handshake packet
    // is resent after 1 s and 3 s, and the query layer tries a failed connection once more.
    ['./plugins/withConnectTimeout', { connectTimeoutMs: 6_000 }],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: SPLASH_LIGHT,
        dark: { image: './assets/splash-icon.png', backgroundColor: SPLASH_DARK },
      },
    ],
    [
      'expo-localization',
      {
        supportedLocales: { ios: ['en', 'de', 'sq'], android: ['en', 'de', 'sq'] },
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'fiberglass-aa saves your location once when you start and once when you stop work. It is never tracked in between.',
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Use Face ID to unlock fiberglass-aa without typing your password.',
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: 'Take a photo of a sick note or certificate to attach it to a leave request.',
        photosPermission: 'Choose a photo of a sick note or certificate to attach it to a leave request.',
        microphonePermission: false,
      },
    ],
    [
      'expo-notifications',
      {
        color: NOTIFICATION_ACCENT,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL || null,
  },
});
