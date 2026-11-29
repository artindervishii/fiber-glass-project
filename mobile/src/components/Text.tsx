import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme, type AnyTextVariant, type ColorName } from '@/theme';

export interface TextProps extends RNTextProps {
  /** `FG/` text style (or a component style from typography.ts). Default `bodyDefault`. */
  variant?: AnyTextVariant;
  /** Colour token. Default `textPrimary`. */
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
}

/** Text with design typography, tabular numerals and capped font scaling. */
export function Text({ variant = 'bodyDefault', color = 'textPrimary', align, style, ...rest }: TextProps) {
  const theme = useTheme();
  const resolved = theme.text[variant];
  return (
    <RNText
      maxFontSizeMultiplier={resolved.maxFontSizeMultiplier}
      {...rest}
      style={[resolved.style, { color: theme.colors[color] }, align ? { textAlign: align } : null, style]}
    />
  );
}
