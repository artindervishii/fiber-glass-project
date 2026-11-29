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
  setBiometricUnlockEnabled,
  signIn,
  signOut,
  unlockSession,
  useSessionStore,
  type SignInInput,
} from './session';
export { getDeviceId } from './secureStorage';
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
