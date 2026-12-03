/** Theme picked on this browser. Without the cookie the dashboard follows the system setting. */
export const THEME_COOKIE = 'fg_theme';

export type ThemePreference = 'light' | 'dark' | 'system';

export function parseTheme(value: string | undefined | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** Class for <html>: 'light' / 'dark' force a theme; none lets prefers-color-scheme decide. */
export function themeClass(preference: ThemePreference): string | undefined {
  return preference === 'system' ? undefined : preference;
}
