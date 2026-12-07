import * as Device from 'expo-device';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

import { publicApi, queryClient, refreshAccessToken, registerAuthHooks, toApiError, unwrap } from '@/api';
import { currentLanguage, isLanguage, readStoredLanguage, setAppLanguage } from '@/i18n';

import { localAccessTokenExpiry } from './jwt';
import {
  clearCachedUser,
  clearRefreshToken,
  getDeviceId,
  readCachedUser,
  resetDeviceIdCacheForTests,
  readRefreshToken,
  writeCachedUser,
  writeRefreshToken,
} from './secureStorage';
import type { AuthResponse, SessionStatus, SessionUser, SignedOutReason } from './types';

/** Refresh a little before the access token runs out. */
const EXPIRY_MARGIN_MS = 30_000;
const BIOMETRIC_KEY = 'preferences.biometricUnlock';

interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  /** Why the last session ended (shown on the login screen), null on a clean start. */
  signedOutReason: SignedOutReason | null;
  /** Access token lives in memory only. */
  accessToken: string | null;
  accessTokenExpiresAt: number | null;
}

const initialState: SessionState = {
  status: 'booting',
  user: null,
  signedOutReason: null,
  accessToken: null,
  accessTokenExpiresAt: null,
};

export const useSessionStore = create<SessionState>(() => initialState);

// ---- subscriptions for other features (cache cleanup, push registration, ...) ----

type SignedInListener = (user: SessionUser) => void;
type SignedOutListener = (event: { userId: string | null; reason: SignedOutReason }) => void;

const signedInListeners = new Set<SignedInListener>();
const signedOutListeners = new Set<SignedOutListener>();

/** Called after a successful sign-in or session restore. Returns an unsubscribe function. */
export function onSignedIn(listener: SignedInListener): () => void {
  signedInListeners.add(listener);
  return () => signedInListeners.delete(listener);
}

/** Called after sign-out or session expiry, once tokens and caches are gone. Returns an unsubscribe function. */
export function onSignedOut(listener: SignedOutListener): () => void {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

function emitSignedIn(user: SessionUser): void {
  for (const listener of signedInListeners) {
    try {
      listener(user);
    } catch (error) {
      console.error('onSignedIn listener failed', error);
    }
  }
}

function emitSignedOut(userId: string | null, reason: SignedOutReason): void {
  for (const listener of signedOutListeners) {
    try {
      listener({ userId, reason });
    } catch (error) {
      console.error('onSignedOut listener failed', error);
    }
  }
}

// ---- helpers ----

/** Biometric unlock opt-in (per device), reactive for the settings toggle. */
export const useBiometricPreference = create<{ enabled: boolean }>(() => ({
  enabled: Storage.getItemSync(BIOMETRIC_KEY) === '1',
}));

export function isBiometricUnlockEnabled(): boolean {
  return useBiometricPreference.getState().enabled;
}

export function setBiometricUnlockEnabled(enabled: boolean): void {
  Storage.setItemSync(BIOMETRIC_KEY, enabled ? '1' : '0');
  useBiometricPreference.setState({ enabled });
}

function currentAccessToken(): string | null {
  const { accessToken, accessTokenExpiresAt } = useSessionStore.getState();
  if (!accessToken || !accessTokenExpiresAt) return null;
  return accessTokenExpiresAt - EXPIRY_MARGIN_MS > Date.now() ? accessToken : null;
}

async function applyAuthResponse(response: AuthResponse): Promise<SessionUser> {
  const previous = useSessionStore.getState().user;
  const user: SessionUser = {
    id: response.user.id,
    employeeId: response.user.employeeId,
    displayName: response.user.displayName,
    language: response.user.language,
    // Keep what the profile added for the same user (employee number for the unlock screen).
    ...(previous?.id === response.user.id && previous.employeeNumber
      ? { employeeNumber: previous.employeeNumber }
      : {}),
  };
  await writeRefreshToken({ token: response.refreshToken, expiresAt: response.refreshTokenExpiresAt });
  await writeCachedUser(user);
  useSessionStore.setState({
    user,
    accessToken: response.accessToken,
    accessTokenExpiresAt: localAccessTokenExpiry(
      response.accessToken,
      response.accessTokenExpiresAt,
      Date.now(),
    ),
  });
  return user;
}

function statusAfterAuth(mustChangePassword: boolean, requireUnlock: boolean): SessionStatus {
  if (mustChangePassword) return 'mustChangePassword';
  return requireUnlock && isBiometricUnlockEnabled() ? 'locked' : 'signedIn';
}

/**
 * Exchanges the stored refresh token for new tokens. Resolves the new access token, or null when the
 * server says the session is over. Throws an ApiError when the server could not be reached, so callers
 * can keep the session and try later.
 */
async function performRefresh(): Promise<string | null> {
  const stored = await readRefreshToken();
  if (!stored) return null;
  const deviceId = await getDeviceId();
  try {
    const response = await unwrap(
      publicApi.POST('/api/v1/auth/refresh', { body: { refreshToken: stored.token, deviceId } }),
    );
    await applyAuthResponse(response);
    lastRefreshRequiredPasswordChange = response.mustChangePassword;
    const { status } = useSessionStore.getState();
    if (response.mustChangePassword && (status === 'signedIn' || status === 'locked')) {
      useSessionStore.setState({ status: 'mustChangePassword' });
    }
    return response.accessToken;
  } catch (error) {
    const apiError = toApiError(error);
    if (
      apiError.kind === 'http' &&
      apiError.status >= 400 &&
      apiError.status < 500 &&
      apiError.status !== 429
    ) {
      return null;
    }
    throw apiError;
  }
}

let hooksRegistered = false;
let lastRefreshRequiredPasswordChange = false;

/** Connects the API client to this session (token, refresh, expiry). Idempotent. */
export function registerSessionWithApi(): void {
  if (hooksRegistered) return;
  hooksRegistered = true;
  registerAuthHooks({
    getAccessToken: currentAccessToken,
    refresh: performRefresh,
    onSessionExpired: () => {
      if (useSessionStore.getState().status !== 'signedOut') {
        void signOut({ reason: 'expired', revoke: false });
      }
    },
    onPasswordChangeRequired: () => {
      const { status } = useSessionStore.getState();
      if (status === 'signedIn' || status === 'locked')
        useSessionStore.setState({ status: 'mustChangePassword' });
    },
  });
}

/** How long launch waits for the server before letting a cached user in. */
const BOOT_REFRESH_WAIT_MS = 4000;
const SLOW = Symbol('slow');

/** Resolves the refresh, or SLOW if it takes longer than `ms`. Clears its timer either way. */
async function raceWithTimeout(
  refresh: Promise<string | null>,
  ms: number,
): Promise<string | null | typeof SLOW> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<typeof SLOW>((resolve) => {
    timer = setTimeout(() => resolve(SLOW), ms);
  });
  try {
    return await Promise.race([refresh, slow]);
  } finally {
    clearTimeout(timer);
  }
}

function finishRefreshInBackground(refresh: Promise<string | null>): void {
  refresh.then(
    (token) => {
      if (!token && useSessionStore.getState().status !== 'signedOut') void endSession('expired');
    },
    (error: unknown) => {
      // Still offline: requests retry the refresh later through the API client.
      console.warn('Background session refresh failed', toApiError(error).kind);
    },
  );
}

// ---- actions ----

/**
 * Restores the session on launch. With a stored refresh token it refreshes; if the server can't be
 * reached the previously signed-in user gets in with the cached profile (attendance works offline) and
 * requests refresh later. A rejected refresh token ends the session.
 */
export async function bootSession(): Promise<SessionStatus> {
  registerSessionWithApi();
  const [stored, cachedUser] = await Promise.all([readRefreshToken(), readCachedUser()]);
  if (!stored) {
    useSessionStore.setState({ ...initialState, status: 'signedOut' });
    return 'signedOut';
  }

  lastRefreshRequiredPasswordChange = false;
  const refresh = refreshAccessToken();
  try {
    // On a slow site connection don't hold the splash: the cached user gets in and the refresh finishes later.
    const outcome = cachedUser ? await raceWithTimeout(refresh, BOOT_REFRESH_WAIT_MS) : await refresh;
    if (outcome === SLOW) {
      finishRefreshInBackground(refresh);
      useSessionStore.setState({ user: cachedUser, accessToken: null, accessTokenExpiresAt: null });
    } else if (!outcome) {
      await endSession('expired');
      return 'signedOut';
    }
  } catch (error) {
    if (!cachedUser) {
      // No cached user to fall back to: keep the token for a later attempt, but show login.
      console.warn('Session restore failed without a cached user', toApiError(error).kind);
      useSessionStore.setState({ ...initialState, status: 'signedOut' });
      return 'signedOut';
    }
    useSessionStore.setState({ user: cachedUser, accessToken: null, accessTokenExpiresAt: null });
  }

  const user = useSessionStore.getState().user ?? cachedUser;
  if (!user) {
    await endSession('expired');
    return 'signedOut';
  }
  const status = statusAfterAuth(lastRefreshRequiredPasswordChange, true);
  useSessionStore.setState({ status, signedOutReason: null });
  emitSignedIn(user);
  return status;
}

export interface SignInInput {
  login: string;
  password: string;
}

/** Signs in with employee number or email and password. Throws ApiError on failure. */
export async function signIn({ login, password }: SignInInput): Promise<SessionStatus> {
  registerSessionWithApi();
  const deviceId = await getDeviceId();
  const deviceName = Device.deviceName ?? Device.modelName ?? 'Unknown device';
  const response = await unwrap(
    publicApi.POST('/api/v1/auth/login', { body: { login: login.trim(), password, deviceId, deviceName } }),
  );
  const previous = useSessionStore.getState().user;
  if (previous && previous.id !== response.user.id) {
    // Someone else signed in from the unlock screen: nothing of the previous user may stay visible.
    queryClient.clear();
    emitSignedOut(previous.id, 'loggedOut');
  }
  const user = await applyAuthResponse(response);
  adoptServerLanguage(user.language);
  const status = statusAfterAuth(response.mustChangePassword, false);
  useSessionStore.setState({ status, signedOutReason: null });
  emitSignedIn(user);
  return status;
}

/**
 * The profile tells the session the employee number once known, so the unlock screen can show
 * "sign in as Arben Krasniqi (FG-2041)" even offline.
 */
export function rememberEmployeeNumber(employeeNumber: string): void {
  const { user } = useSessionStore.getState();
  if (!user || user.employeeNumber === employeeNumber) return;
  const next = { ...user, employeeNumber };
  useSessionStore.setState({ user: next });
  writeCachedUser(next).catch((error: unknown) => console.warn('Caching the user failed', error));
}

/** On first sign-in on this device, use the language from the employee's profile. */
function adoptServerLanguage(language: SessionUser['language']): void {
  if (readStoredLanguage() !== null || !isLanguage(language) || currentLanguage() === language) return;
  setAppLanguage(language).catch((error: unknown) =>
    console.warn('Applying the profile language failed', error),
  );
}

/**
 * - `signedIn`: the refresh gave a token without the forced change; the app opens;
 * - `signedOut`: the server ended the session or still asks for a change; sign in with the new password;
 * - `retry`: the server couldn't be reached; the new password is saved and the screen offers to try again.
 */
export type PasswordChangeOutcome = 'signedIn' | 'signedOut' | 'retry';

/**
 * After the forced password change succeeded: the current access token still carries the "change password"
 * restriction, so fetch a fresh one. The app opens only when that refresh succeeded and the server no longer
 * asks for a change.
 */
export async function completePasswordChange(): Promise<PasswordChangeOutcome> {
  useSessionStore.setState({ accessToken: null, accessTokenExpiresAt: null });
  // Only a refresh answered now may clear the forced change.
  lastRefreshRequiredPasswordChange = true;
  let token: string | null;
  try {
    token = await refreshAccessToken();
  } catch (error) {
    console.warn('Refresh after password change failed', toApiError(error).kind);
    return 'retry';
  }
  if (token && !lastRefreshRequiredPasswordChange) {
    const { status } = useSessionStore.getState();
    if (status === 'mustChangePassword') useSessionStore.setState({ status: 'signedIn' });
    return status === 'signedOut' ? 'signedOut' : 'signedIn';
  }
  // The refresh token was refused (null), or the server still asks for a change: start over with a sign-in.
  await signOut({ reason: 'passwordChanged', revoke: token !== null });
  return 'signedOut';
}

/** Biometric check passed: open the existing session. */
export function unlockSession(): void {
  if (useSessionStore.getState().status === 'locked') {
    useSessionStore.setState({ status: 'signedIn' });
  }
}

/** Requires biometric unlock again (e.g. after the app was in the background), if enabled. */
export function lockSession(): void {
  if (useSessionStore.getState().status === 'signedIn' && isBiometricUnlockEnabled()) {
    useSessionStore.setState({ status: 'locked' });
  }
}

async function endSession(reason: SignedOutReason): Promise<void> {
  const userId = useSessionStore.getState().user?.id ?? null;
  await clearRefreshToken();
  await clearCachedUser();
  queryClient.clear();
  useSessionStore.setState({ ...initialState, status: 'signedOut', signedOutReason: reason });
  emitSignedOut(userId, reason);
}

/**
 * Ends the session: revokes the refresh token on the server when reachable, then clears tokens, the
 * query cache and the cached profile. Local attendance data (outbox) is deliberately kept.
 */
export async function signOut({
  reason = 'loggedOut',
  revoke = true,
}: { reason?: SignedOutReason; revoke?: boolean } = {}): Promise<void> {
  if (revoke) {
    const stored = await readRefreshToken();
    if (stored) {
      try {
        await unwrap(publicApi.POST('/api/v1/auth/logout', { body: { refreshToken: stored.token } }));
      } catch (error) {
        // Offline or server error: the token expires on its own; signing out locally must still work.
        console.warn('Server logout failed', toApiError(error).kind);
      }
    }
  }
  await endSession(reason);
}

/** Test helper: resets in-memory state and subscriptions. */
export function resetSessionForTests(): void {
  useSessionStore.setState(initialState, true);
  signedInListeners.clear();
  signedOutListeners.clear();
  hooksRegistered = false;
  lastRefreshRequiredPasswordChange = false;
  resetDeviceIdCacheForTests();
  registerAuthHooks(null);
}
