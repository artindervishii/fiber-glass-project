import { useShallow } from 'zustand/react/shallow';

import { useSessionStore } from './session';

export {
  bootSession,
  completePasswordChange,
  isBiometricUnlockEnabled,
  lockSession,
  onSignedIn,
  onSignedOut,
  registerSessionWithApi,
  rememberEmployeeNumber,
  setBiometricUnlockEnabled,
  signIn,
  signOut,
  unlockSession,
  useBiometricPreference,
  useSessionStore,
  type PasswordChangeOutcome,
  type SignInInput,
} from './session';
export { getDeviceId } from './secureStorage';
export { authenticateWithBiometrics, getBiometricKind, type BiometricKind } from './biometrics';
export { setLogoutWarning, useLogoutWarnings } from './logoutWarnings';
export { LOCK_AFTER_BACKGROUND_MS, useAutoLock } from './useAutoLock';
export type { SessionStatus, SessionUser, SignedOutReason } from './types';

/** Session status and user for screens. */
export function useSession() {
  return useSessionStore(
    useShallow((s) => ({ status: s.status, user: s.user, signedOutReason: s.signedOutReason })),
  );
}

/** The signed-in user (null when signed out). Self-service endpoints take the employee from the token. */
export function useCurrentUser() {
  return useSessionStore((s) => s.user);
}
