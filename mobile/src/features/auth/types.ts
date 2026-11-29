import type { components } from '@/api/schema';

export type AuthResponse = components['schemas']['AuthResponse'];

/** The signed-in user as returned by login/refresh (`user`), cached for offline start. */
export interface SessionUser {
  id: string;
  employeeId: string;
  displayName: string;
  language: string;
}

/**
 * - `booting`: reading the stored session on launch;
 * - `signedOut`: no session; show login;
 * - `locked`: a session exists but biometric unlock is required first;
 * - `signedIn`: ready (possibly offline with a cached user and no access token yet);
 * - `mustChangePassword`: signed in after an admin reset; only the password change screen is allowed.
 */
export type SessionStatus = 'booting' | 'signedOut' | 'locked' | 'signedIn' | 'mustChangePassword';

export type SignedOutReason = 'loggedOut' | 'expired';
