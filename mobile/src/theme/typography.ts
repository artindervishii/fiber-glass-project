import type { TextStyle } from 'react-native';

import { rawTextStyles, type FontFamilyName, type RawTextStyle, type TextVariant } from './tokens';

/**
 * Font files loaded at startup (see `fontAssets`). Each weight is its own family because Android
 * ignores `fontWeight` for custom fonts; we therefore never set `fontWeight` together with a family.
 */
export const fontFiles = {
  Manrope: { 700: 'Manrope_700Bold', 800: 'Manrope_800ExtraBold' },
  Inter: { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' },
} as const satisfies Record<FontFamilyName, Partial<Record<RawTextStyle['fontWeight'], string>>>;

export function fontFamilyFor(family: FontFamilyName, weight: RawTextStyle['fontWeight']): string {
  const files: Partial<Record<RawTextStyle['fontWeight'], string>> = fontFiles[family];
  const file = files[weight];
  if (!file) {
    throw new Error(`No font file loaded for ${family} ${weight}`);
  }
  return file;
}

/** Text size multiplier caps from design/text-styles.json rules. */
export const MAX_FONT_SCALE = 1.3;
export const MAX_FONT_SCALE_DISPLAY = 1.15;

export interface ResolvedTextStyle {
  style: TextStyle;
  maxFontSizeMultiplier: number;
}

/**
 * Text drawn in the design's component masters that has no `FG/` style of its own (values read from
 * design/components/*.json). Kept here so components never carry raw font sizes.
 */
const componentTextStyles = {
  /** Tab screen title ("Hours", "Profile"): Manrope 700 24/30. */
  titleLarge: { fontFamily: 'Manrope', fontWeight: 700, fontSize: 24, lineHeight: 30, letterSpacing: 0 },
  /** Compact (48 px) button label: Inter 700 15/22. */
  labelButtonCompact: {
    fontFamily: 'Inter',
    fontWeight: 700,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0,
  },
  /** Segmented control and choice chip labels: Inter 600 15/20. */
  labelControl: { fontFamily: 'Inter', fontWeight: 600, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  /** Notification title and banner titles: Inter 700 15/22. */
  titleRow: { fontFamily: 'Inter', fontWeight: 700, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  /** Banner and toast-action titles: Inter 700 14/20. */
  titleBanner: { fontFamily: 'Inter', fontWeight: 700, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  /** Value on a settings row ("English"): Inter 500 15/20. */
  valueSetting: { fontFamily: 'Inter', fontWeight: 500, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  /** Section label above grouped lists ("Settings"): Inter 600 12/18. */
  labelGroup: { fontFamily: 'Inter', fontWeight: 600, fontSize: 12, lineHeight: 18, letterSpacing: 0 },
  /** Week strand day and value labels: Inter 600/700 13/16. */
  labelStrandDay: { fontFamily: 'Inter', fontWeight: 600, fontSize: 13, lineHeight: 16, letterSpacing: 0 },
  labelStrandValue: { fontFamily: 'Inter', fontWeight: 700, fontSize: 13, lineHeight: 16, letterSpacing: 0 },
  /** Unread badge on the bell: Inter 700 11/18. */
  labelBadge: { fontFamily: 'Inter', fontWeight: 700, fontSize: 11, lineHeight: 18, letterSpacing: 0 },
  /** Day number on a timesheet row: Manrope 800 22/26. */
  numeralDay: { fontFamily: 'Manrope', fontWeight: 800, fontSize: 22, lineHeight: 26, letterSpacing: 0 },
  /** Totals on rows and the week card ("8:52", "25:19"): Manrope 800 20/24. */
  numeralRow: { fontFamily: 'Manrope', fontWeight: 800, fontSize: 20, lineHeight: 24, letterSpacing: 0 },
  /** Tagline under the logo: Inter 500 15/22. */
  bodyMedium: { fontFamily: 'Inter', fontWeight: 500, fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  /** Logo wordmark: Manrope 800 30, tracking -0.8. */
  wordmark: { fontFamily: 'Manrope', fontWeight: 800, fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
} as const satisfies Record<string, RawTextStyle>;

export type ComponentTextVariant = keyof typeof componentTextStyles;
export type AnyTextVariant = TextVariant | ComponentTextVariant;

/**
 * Styles that show numbers which change in place (timers, totals, strand values) use tabular figures so
 * digits do not shift. Running text keeps proportional figures: Inter's tabular feature also widens
 * hyphens ("Leipzig-Gohlis", "FG-2041").
 */
const TABULAR = /^(display|numeral)|^labelStrandValue$|^labelBadge$/;

function resolveRaw(raw: RawTextStyle, display: boolean, tabular: boolean): ResolvedTextStyle {
  return {
    style: {
      fontFamily: fontFamilyFor(raw.fontFamily, raw.fontWeight),
      fontSize: raw.fontSize,
      lineHeight: raw.lineHeight,
      letterSpacing: raw.letterSpacing,
      ...(tabular ? { fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] } : null),
    },
    maxFontSizeMultiplier: display ? MAX_FONT_SCALE_DISPLAY : MAX_FONT_SCALE,
  };
}

export const textStyles = {
  ...(Object.fromEntries(
    (Object.keys(rawTextStyles) as TextVariant[]).map((variant) => [
      variant,
      resolveRaw(rawTextStyles[variant], variant.startsWith('display'), TABULAR.test(variant)),
    ]),
  ) as Record<TextVariant, ResolvedTextStyle>),
  ...(Object.fromEntries(
    (Object.keys(componentTextStyles) as ComponentTextVariant[]).map((variant) => [
      variant,
      resolveRaw(componentTextStyles[variant], variant === 'wordmark', TABULAR.test(variant)),
    ]),
  ) as Record<ComponentTextVariant, ResolvedTextStyle>),
};

/** Returns a font family with a different weight for the same variant (e.g. active tab labels use 700). */
export function withWeight(variant: TextVariant, weight: RawTextStyle['fontWeight']): TextStyle {
  return { fontFamily: fontFamilyFor(rawTextStyles[variant].fontFamily, weight) };
}

/** Font assets to load at startup (keys are the family names used above). */
export function fontAssetNames(): string[] {
  return Object.values(fontFiles).flatMap((byWeight) => Object.values(byWeight));
}

export type { TextVariant };
