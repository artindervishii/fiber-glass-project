import * as SecureStore from 'expo-secure-store';

import type { MyProfile } from './types';

const KEY = 'profile.me';
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/**
 * Last `GET /me` answer, kept in the secure store so Profile (and the unlock screen) work offline after a
 * restart. Cleared on sign-out.
 */
export async function readCachedProfile(userId: string): Promise<MyProfile | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as { userId?: string; profile?: MyProfile };
  return parsed.userId === userId && parsed.profile ? parsed.profile : null;
}

export async function writeCachedProfile(userId: string, profile: MyProfile): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify({ userId, profile }), OPTIONS);
}

export async function clearCachedProfile(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
}
