import { useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { LoginScreen } from './LoginScreen';
import { useSessionStore } from './session';

/**
 * Full-screen unlock on top of the app while the session is locked (biometric unlock is on). The app
 * stays mounted underneath so the user returns to the same screen.
 */
export function UnlockOverlay() {
  const locked = useSessionStore((s) => s.status === 'locked');

  useEffect(() => {
    if (!locked) return;
    // Back must not navigate the hidden app underneath: it leaves the app instead.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => subscription.remove();
  }, [locked]);

  if (!locked) return null;
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal testID="unlock-overlay">
      <LoginScreen mode="unlock" />
    </View>
  );
}
