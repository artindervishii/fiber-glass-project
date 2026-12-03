'use client';

import type { Locale } from '@/i18n/config';
import { LOCALE_COOKIE } from '@/i18n/config';
import { SIDEBAR_COOKIE, type SidebarPreference } from './sidebar';
import { THEME_COOKIE, type ThemePreference } from './theme';

const ONE_YEAR = 365 * 24 * 60 * 60;

function writeCookie(name: string, value: string | null) {
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  document.cookie =
    value === null
      ? `${name}=; path=/; max-age=0; samesite=lax${secure}`
      : `${name}=${encodeURIComponent(value)}; path=/; max-age=${ONE_YEAR}; samesite=lax${secure}`;
}

/** Applies a theme at once (class on <html>) and remembers it for server renders. */
export function applyThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  if (preference !== 'system') root.classList.add(preference);
  writeCookie(THEME_COOKIE, preference === 'system' ? null : preference);
}

/** Remembers the language; the caller refreshes the route so server components re-render in it. */
export function storeLocale(locale: Locale): void {
  writeCookie(LOCALE_COOKIE, locale);
  document.documentElement.lang = locale;
}

export function readThemePreference(): ThemePreference {
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.classList.contains('light')) return 'light';
  return 'system';
}

/** Remembers whether the sidebar is collapsed so server renders draw it the same way. */
export function storeSidebarPreference(preference: SidebarPreference): void {
  writeCookie(SIDEBAR_COOKIE, preference === 'auto' ? null : preference);
}
