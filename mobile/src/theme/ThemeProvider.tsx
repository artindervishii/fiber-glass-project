import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useThemePreferenceStore, type ThemePreference } from './themePreference';
import { elevations, palettes, radius, size, space, type Elevation, type Palette } from './tokens';
import { textStyles } from './typography';

export type ColorScheme = 'light' | 'dark';

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
  space: typeof space;
  radius: typeof radius;
  size: typeof size;
  /** Shadows for floating layers only (sheets, dialogs, menus, toasts). */
  elevation: Elevation;
  text: typeof textStyles;
}

export function buildTheme(scheme: ColorScheme): Theme {
  return {
    scheme,
    colors: palettes[scheme],
    space,
    radius,
    size,
    elevation: elevations[scheme],
    text: textStyles,
  };
}

const lightTheme = buildTheme('light');
const darkTheme = buildTheme('dark');

const ThemeContext = createContext<Theme | null>(null);

export function resolveScheme(preference: ThemePreference, system: string | null | undefined): ColorScheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

interface ThemeProviderProps {
  children: ReactNode;
  /** Forces a scheme (tests, previews). Normally the persisted preference decides. */
  scheme?: ColorScheme;
}

export function ThemeProvider({ children, scheme: forced }: ThemeProviderProps) {
  const preference = useThemePreferenceStore((s) => s.preference);
  const system = useColorScheme();
  const scheme = forced ?? resolveScheme(preference, system);
  const theme = scheme === 'dark' ? darkTheme : lightTheme;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.backgroundApp).catch((error: unknown) => {
      if (__DEV__) console.warn('Could not set root background colour', error);
    });
  }, [theme]);

  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside ThemeProvider');
  return theme;
}

/** Memoised StyleSheet-like factory bound to the current theme. */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
