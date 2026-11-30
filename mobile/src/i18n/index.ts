import { getLocales } from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import i18next, { changeLanguage, use as registerPlugin } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { isLanguage, LANGUAGES, NAMESPACES, resources, type Language } from './resources';

const STORAGE_KEY = 'preferences.language';

/** First supported language in the device's preference list, else English. */
export function detectDeviceLanguage(): Language {
  for (const locale of getLocales()) {
    if (isLanguage(locale.languageCode)) return locale.languageCode;
  }
  return 'en';
}

export function readStoredLanguage(): Language | null {
  const stored = Storage.getItemSync(STORAGE_KEY);
  return isLanguage(stored) ? stored : null;
}

let initialised = false;

/** Initialises i18next synchronously with the persisted choice (or the device language). Idempotent. */
export function initI18n(language: Language = readStoredLanguage() ?? detectDeviceLanguage()) {
  if (!initialised) {
    initialised = true;
    void registerPlugin(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: 'en',
      supportedLngs: [...LANGUAGES],
      ns: [...NAMESPACES],
      defaultNS: 'common',
      interpolation: { escapeValue: false },
      returnNull: false,
      initAsync: false,
      react: { useSuspense: false },
    });
  }
  return i18next;
}

/** Changes the app language immediately and persists it for the next launch. */
export async function setAppLanguage(language: Language): Promise<void> {
  Storage.setItemSync(STORAGE_KEY, language);
  await changeLanguage(language);
}

export function currentLanguage(): Language {
  return isLanguage(i18next.language) ? i18next.language : 'en';
}

export { i18next };
export { LANGUAGES, NAMESPACES, isLanguage, type Language, type Namespace } from './resources';
