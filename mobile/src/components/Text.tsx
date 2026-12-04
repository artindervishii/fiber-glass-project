import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { TABULAR_NUMS, useTheme, type AnyTextVariant, type ColorName } from '@/theme';

export interface TextProps extends RNTextProps {
  /** Text role from the theme (typography.ts). Default `bodyDefault`. */
  variant?: AnyTextVariant;
  /** Colour token. Default `textPrimary`. */
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
  /**
   * Tabular figures for durations, totals and times inside a text role that is not numeric by itself
   * (the `display*`, `numeral*` and badge roles are tabular already).
   */
  tabular?: boolean;
}

/** Text with the theme's typography, tabular numerals where numbers change, and capped font scaling. */
export function Text({
  variant = 'bodyDefault',
  color = 'textPrimary',
  align,
  tabular = false,
  style,
  ...rest
}: TextProps) {
  const theme = useTheme();
  const resolved = theme.text[variant];
  return (
    <RNText
      maxFontSizeMultiplier={resolved.maxFontSizeMultiplier}
      {...rest}
      style={[
        resolved.style,
        { color: theme.colors[color] },
        align ? { textAlign: align } : null,
        tabular ? { fontVariant: TABULAR_NUMS } : null,
        style,
      ]}
    />
  );
}
