import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { lockSession } from './session';

/** With biometric unlock on, the app locks again after this long in the background. */
export const LOCK_AFTER_BACKGROUND_MS = 5 * 60_000;

/** Decides whether returning to the app should ask for biometrics again. */
export function shouldLockOnReturn(backgroundedAt: number | null, now: number): boolean {
  return backgroundedAt !== null && now - backgroundedAt >= LOCK_AFTER_BACKGROUND_MS;
}

/** Locks the session when the app comes back after a long time in the background (if biometrics are on). */
export function useAutoLock(): void {
  useEffect(() => {
    let backgroundedAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background') {
        backgroundedAt = Date.now();
      } else if (state === 'active') {
        if (shouldLockOnReturn(backgroundedAt, Date.now())) lockSession();
        backgroundedAt = null;
      }
    });
    return () => subscription.remove();
  }, []);
}
