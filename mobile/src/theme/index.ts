export {
  ThemeProvider,
  useTheme,
  useThemedStyles,
  buildTheme,
  resolveScheme,
  type Theme,
  type ColorScheme,
} from './ThemeProvider';
export {
  useThemePreferenceStore,
  hydrateThemePreference,
  readStoredThemePreference,
  type ThemePreference,
} from './themePreference';
export {
  palettes,
  space,
  radius,
  size,
  elevations,
  textRoles,
  type ColorName,
  type Elevation,
  type Palette,
} from './tokens';
export {
  textStyles,
  withWeight,
  TABULAR_NUMS,
  MAX_FONT_SCALE,
  MAX_FONT_SCALE_DISPLAY,
  type AnyTextVariant,
  type TextVariant,
} from './typography';
export { fontAssets } from './fonts';
export { motion, MOTION_CURVE } from './motion';

/** Adds an alpha channel to a 6-digit token colour (e.g. a cyan halo at 18 %). */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) throw new Error(`withAlpha expects #RRGGBB, got ${color}`);
  const channel = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${color}${channel}`;
}
