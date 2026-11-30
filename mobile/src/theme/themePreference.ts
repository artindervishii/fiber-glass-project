import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';
import { create } from 'zustand';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'preferences.theme';
const VALUES: readonly ThemePreference[] = ['system', 'light', 'dark'];

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (VALUES as readonly string[]).includes(value);
}

/** Reads the persisted choice synchronously so the first frame already uses the right theme. */
export function readStoredThemePreference(): ThemePreference {
  const stored = Storage.getItemSync(STORAGE_KEY);
  return isThemePreference(stored) ? stored : 'system';
}

/** Keeps native UI (keyboard, alerts, pickers) on the same scheme as the app. */
function applyToNative(preference: ThemePreference): void {
  Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
}

interface ThemePreferenceState {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export const useThemePreferenceStore = create<ThemePreferenceState>((set) => ({
  preference: 'system',
  setPreference: (preference) => {
    Storage.setItemSync(STORAGE_KEY, preference);
    applyToNative(preference);
    set({ preference });
  },
}));

/** Loads the stored preference into the store; call once at startup before rendering. */
export function hydrateThemePreference(): void {
  const preference = readStoredThemePreference();
  applyToNative(preference);
  useThemePreferenceStore.setState({ preference });
}
