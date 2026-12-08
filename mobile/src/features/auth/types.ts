import type { components } from '@/api/schema';

export type AuthResponse = components['schemas']['TokenResponse'];
export type AuthUser = components['schemas']['AuthUser'];

/** The signed-in user as returned by login/refresh (`user`), cached for offline start. */
export interface SessionUser {
  id: string;
  /** Absent for accounts without an employee record. */
  employeeId?: string;
  displayName: string;
  language: AuthUser['language'];
  /** Employee number ("FG-2041"), added once the profile has loaded. */
  employeeNumber?: string;
}

/**
 * - `booting`: reading the stored session on launch;
 * - `signedOut`: no session; show login;
 * - `locked`: a session exists but biometric unlock is required first;
 * - `signedIn`: ready (possibly offline with a cached user and no access token yet);
 * - `mustChangePassword`: signed in after an admin reset; only the password change screen is allowed.
 */
export type SessionStatus = 'booting' | 'signedOut' | 'locked' | 'signedIn' | 'mustChangePassword';

/**
 * - `loggedOut`: the user signed out;
 * - `expired`: the server ended the session;
 * - `temporaryPasswordExpired`: the forced change came too late; the administrator issues a new one;
 * - `passwordChanged`: the forced change succeeded but the session couldn't continue; sign in again.
 */
export type SignedOutReason = 'loggedOut' | 'expired' | 'temporaryPasswordExpired' | 'passwordChanged';
