import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { SessionUser } from './types';

const KEYS = {
  deviceId: 'device.id',
  refreshToken: 'auth.refreshToken',
  refreshTokenExpiresAt: 'auth.refreshTokenExpiresAt',
  user: 'auth.user',
} as const;

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let deviceIdPromise: Promise<string> | null = null;

/** Stable per-install device ID, created once and kept in the secure store. */
export function getDeviceId(): Promise<string> {
  deviceIdPromise ??= (async () => {
    const existing = await SecureStore.getItemAsync(KEYS.deviceId, OPTIONS);
    if (existing) return existing;
    const created = randomUUID();
    await SecureStore.setItemAsync(KEYS.deviceId, created, OPTIONS);
    return created;
  })().catch((error: unknown) => {
    deviceIdPromise = null;
    throw error;
  });
  return deviceIdPromise;
}

/** Test helper: forget the memoised device ID. */
export function resetDeviceIdCacheForTests(): void {
  deviceIdPromise = null;
}

export interface StoredRefreshToken {
  token: string;
  expiresAt: string;
}

export async function readRefreshToken(): Promise<StoredRefreshToken | null> {
  const [token, expiresAt] = await Promise.all([
    SecureStore.getItemAsync(KEYS.refreshToken, OPTIONS),
    SecureStore.getItemAsync(KEYS.refreshTokenExpiresAt, OPTIONS),
  ]);
  if (!token) return null;
  return { token, expiresAt: expiresAt ?? '' };
}

export async function writeRefreshToken(value: StoredRefreshToken): Promise<void> {
  await SecureStore.setItemAsync(KEYS.refreshToken, value.token, OPTIONS);
  await SecureStore.setItemAsync(KEYS.refreshTokenExpiresAt, value.expiresAt, OPTIONS);
}

export async function clearRefreshToken(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(KEYS.refreshToken, OPTIONS),
    SecureStore.deleteItemAsync(KEYS.refreshTokenExpiresAt, OPTIONS),
  ]);
}

/** The last signed-in user, so the app can open offline without contacting the server. */
export async function readCachedUser(): Promise<SessionUser | null> {
  const raw = await SecureStore.getItemAsync(KEYS.user, OPTIONS);
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  return isSessionUser(parsed) ? parsed : null;
}

export async function writeCachedUser(user: SessionUser): Promise<void> {
  await SecureStore.setItemAsync(KEYS.user, JSON.stringify(user), OPTIONS);
}

export async function clearCachedUser(): Promise<void> {
  await SecureStore.deleteItemAsync(KEYS.user, OPTIONS);
}

function isSessionUser(value: unknown): value is SessionUser {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    (v.employeeId === undefined || typeof v.employeeId === 'string') &&
    (v.employeeNumber === undefined || typeof v.employeeNumber === 'string') &&
    typeof v.displayName === 'string' &&
    (v.language === 'en' || v.language === 'de' || v.language === 'sq')
  );
}
