import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { I18nextProvider } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { queryClient, wireQueryManagers } from '@/api';
import { ToastHost } from '@/components';
import { bootSession, useAutoLock, useSessionStore, type SessionStatus } from '@/features/auth';
import { UnlockOverlay } from '@/features/auth/UnlockOverlay';
import { NotificationsBoundary } from '@/features/notifications/NotificationsBoundary';
import { registerProfileCleanup } from '@/features/profile/api';
import { registerWorkRecordsCleanup } from '@/features/site-reports/cleanup';
import { prepareSplash, SplashA11yGate, SplashHost } from '@/features/splash';
import { i18next, initI18n } from '@/i18n';
import { SyncBoundary } from '@/offline/SyncBoundary';
import { fontAssets, hydrateThemePreference, motion, ThemeProvider, useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

// Synchronous start-up: stored theme and language apply before the first frame.
hydrateThemePreference();
initI18n();
wireQueryManagers();
prepareSplash();

registerProfileCleanup();
registerWorkRecordsCleanup();

/**
 * Where each session status may be. A locked session keeps the app mounted underneath the unlock
 * overlay, so the user returns to where they were.
 */
function targetFor(status: SessionStatus): '/login' | '/change-password' | '/' | null {
  switch (status) {
    case 'signedOut':
      return '/login';
    case 'mustChangePassword':
      return '/change-password';
    case 'signedIn':
    case 'locked':
      return '/';
    default:
      return null;
  }
}

function RootNavigator() {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const status = useSessionStore((s) => s.status);
  const segments = useSegments();
  const router = useRouter();
  const signedIn = status === 'signedIn' || status === 'locked';
  useAutoLock();

  useEffect(() => {
    const target = targetFor(status);
    if (!target) return;
    const first = segments[0];
    const inAuth = first === '(auth)';
    const current = `/${segments.slice(1).join('/')}`;
    if (signedIn) {
      if (inAuth) router.replace('/');
    } else if (!inAuth || current !== target) {
      router.replace(target);
    }
  }, [status, segments, router, signedIn]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.backgroundApp },
        animation: reduceMotion ? 'fade' : 'slide_from_right',
        animationDuration: motion.push,
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="profile" />
        {/* Route groups S6/S7 add; until their folders exist Expo Router only logs a dev warning. */}
        <Stack.Screen name="hours" />
        <Stack.Screen name="leave" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="attendance" />
        <Stack.Screen name="sync" />
        <Stack.Screen name="briefings" />
        <Stack.Screen name="site-reports" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const status = useSessionStore((s) => s.status);

  useEffect(() => {
    bootSession().catch((error: unknown) => {
      console.error('Session boot failed', error);
      useSessionStore.setState({ status: 'signedOut' });
    });
  }, []);

  useEffect(() => {
    if (fontError) console.error('Fonts failed to load; using system fonts', fontError);
  }, [fontError]);

  const ready = (fontsLoaded || Boolean(fontError)) && status !== 'booting';

  // The splash plays from the first frame; the app mounts underneath once fonts and session are known, and
  // the splash hides the launch frame and hands off to the first screen.
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <I18nextProvider i18n={i18next}>
          <ThemeProvider>
            {ready ? (
              <SplashA11yGate>
                <QueryClientProvider client={queryClient}>
                  <SyncBoundary>
                    <NotificationsBoundary>
                      <RootNavigator />
                      <UnlockOverlay />
                      <ToastHost />
                    </NotificationsBoundary>
                  </SyncBoundary>
                </QueryClientProvider>
              </SplashA11yGate>
            ) : null}
            <SplashHost appReady={ready} />
          </ThemeProvider>
        </I18nextProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
