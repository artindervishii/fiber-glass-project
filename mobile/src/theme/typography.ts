import type { TextStyle } from 'react-native';

import {
  textRoles,
  type FontFamilyName,
  type FontWeight,
  type RawTextStyle,
  type TextVariant,
} from './tokens';

/**
 * Font files loaded at startup (see `fontAssets`). Each weight is its own family because Android ignores
 * `fontWeight` for custom fonts; we therefore never set `fontWeight` together with a family. Manrope 800 is
 * the logo wordmark only. Inter 700 stays loaded for the few screens that still ask for it.
 */
export const fontFiles = {
  Manrope: { 600: 'Manrope_600SemiBold', 800: 'Manrope_800ExtraBold' },
  Inter: { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' },
} as const satisfies Record<FontFamilyName, Partial<Record<FontWeight, string>>>;

export function fontFamilyFor(family: FontFamilyName, weight: FontWeight): string {
  const files: Partial<Record<FontWeight, string>> = fontFiles[family];
  const file = files[weight];
  if (!file) {
    throw new Error(`No font file loaded for ${family} ${weight}`);
  }
  return file;
}

/** Text size multiplier caps: running text 130 %, large numbers and the logo 115 %. */
export const MAX_FONT_SCALE = 1.3;
export const MAX_FONT_SCALE_DISPLAY = 1.15;

export interface ResolvedTextStyle {
  style: TextStyle;
  maxFontSizeMultiplier: number;
}

export type AnyTextVariant = TextVariant;

/**
 * Roles that show numbers which change in place (timers, durations, totals, balances, counts) use tabular
 * figures so digits do not shift. Running text keeps proportional figures: Inter's tabular feature also
 * widens hyphens ("Leipzig-Gohlis", "FG-2041"). Any other role can opt in with `<Text tabular>`.
 */
const TABULAR = /^(display|numeral)|^labelStrandValue$|^labelBadge$/;
const DISPLAY = /^display|^wordmark$/;

export const TABULAR_NUMS: TextStyle['fontVariant'] = ['tabular-nums'];

function resolveRaw(raw: RawTextStyle, display: boolean, tabular: boolean): ResolvedTextStyle {
  return {
    style: {
      fontFamily: fontFamilyFor(raw.fontFamily, raw.fontWeight),
      fontSize: raw.fontSize,
      lineHeight: raw.lineHeight,
      letterSpacing: raw.letterSpacing,
      ...(tabular ? { fontVariant: TABULAR_NUMS } : null),
    },
    maxFontSizeMultiplier: display ? MAX_FONT_SCALE_DISPLAY : MAX_FONT_SCALE,
  };
}

export const textStyles = Object.fromEntries(
  (Object.keys(textRoles) as TextVariant[]).map((variant) => [
    variant,
    resolveRaw(textRoles[variant], DISPLAY.test(variant), TABULAR.test(variant)),
  ]),
) as Record<TextVariant, ResolvedTextStyle>;

/** The same role in another weight of its family (e.g. `withWeight('labelTab', 600)`). */
export function withWeight(variant: TextVariant, weight: FontWeight): TextStyle {
  return { fontFamily: fontFamilyFor(textRoles[variant].fontFamily, weight) };
}

/** Font assets to load at startup (keys are the family names used above). */
export function fontAssetNames(): string[] {
  return Object.values(fontFiles).flatMap((byWeight) => Object.values(byWeight));
}

export type { TextVariant };
