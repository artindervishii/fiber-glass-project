// Global jest setup: in-memory stand-ins for native storage and device modules.
import 'react-native-gesture-handler/jestSetup';
import * as ReactNative from 'react-native';

// React Native loads these components lazily on first access. Each first load costs 40–500 ms warm and
// seconds with a cold transform cache under load, and it used to land inside the first test of a file that
// rendered one (a sheet, a spinner, a field, a list), pushing that test past Jest's 5 s timeout. Loading them
// here keeps that cost out of every test's time budget.
const LAZY_COMPONENTS = [
  'ActivityIndicator',
  'FlatList',
  'KeyboardAvoidingView',
  'Modal',
  'SectionList',
  'StatusBar',
  'Switch',
  'TextInput',
] as const;
LAZY_COMPONENTS.forEach((name) => void ReactNative[name]);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

jest.mock('expo-sqlite/kv-store', () => {
  const store = new Map<string, string>();
  const api = {
    getItemSync: (key: string) => store.get(key) ?? null,
    setItemSync: (key: string, value: string) => void store.set(key, value),
    removeItemSync: (key: string) => store.delete(key),
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => void store.set(key, value),
    removeItem: async (key: string) => store.delete(key),
    clearSync: () => store.clear(),
    clear: async () => store.clear(),
  };
  return { __esModule: true, default: api, Storage: api, AsyncStorage: api };
});

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void store.delete(key)),
    getItem: jest.fn((key: string) => store.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => void store.set(key, value)),
    __reset: () => store.clear(),
  };
});

jest.mock('expo-localization', () => ({
  __esModule: true,
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-GB', regionCode: 'GB' }],
  getCalendars: () => [{ timeZone: 'Europe/Berlin', uses24hourClock: true }],
}));

jest.mock('expo-haptics', () => ({
  __esModule: true,
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-crypto', () => ({
  __esModule: true,
  randomUUID: () => require('node:crypto').randomUUID(),
}));
