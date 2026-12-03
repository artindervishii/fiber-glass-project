'use client';

import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
} from 'react';
import { isLocale, type Locale, DEFAULT_LOCALE } from '@/i18n/config';
import { applyThemePreference, storeLocale } from './client';
import type { ThemePreference } from './theme';

interface PreferencesValue {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** The page is re-rendering in a newly chosen language. */
  localePending: boolean;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

/** Theme and language of this browser (cookies), shared by the top bar, the account menu and the sign-in page. */
export function PreferencesProvider({
  initialTheme,
  children,
}: {
  initialTheme: ThemePreference;
  children: ReactNode;
}) {
  const router = useRouter();
  const current = useLocale();
  const locale = isLocale(current) ? current : DEFAULT_LOCALE;
  const [theme, setThemeState] = useState(initialTheme);
  const [localePending, startTransition] = useTransition();

  const setTheme = useCallback((next: ThemePreference) => {
    applyThemePreference(next);
    setThemeState(next);
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      storeLocale(next);
      startTransition(() => router.refresh());
    },
    [router],
  );

  const value = useMemo(
    () => ({ theme, setTheme, locale, setLocale, localePending }),
    [theme, setTheme, locale, setLocale, localePending],
  );
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences must be used inside PreferencesProvider.');
  return value;
}
