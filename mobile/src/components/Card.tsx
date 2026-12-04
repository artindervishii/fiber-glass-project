import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { haptics } from './haptics';

/**
 * - `surface`: the card surface with a 1 px outline (lists, summaries).
 * - `sunken`: a tonal block without an outline (read-only summaries, recorded values).
 * - `brand`: the navy surface. Not for data; kept for screens that still draw it.
 *
 * No card inside a card, and no shadow on any of them.
 */
export type CardTone = 'surface' | 'sunken' | 'brand';

/** 1 px outline of a navy brand card: invisible in light mode, Border/Default in dark (Border/Focus while live). */
export function brandCardBorder(theme: Theme, live = false): string {
  if (theme.scheme !== 'dark') return theme.colors.surfaceBrand;
  return live ? theme.colors.borderFocus : theme.colors.borderDefault;
}

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Default 16; pass 0 for grouped content that pads its own rows. */
  padding?: number;
  tone?: CardTone;
  /** Brand tone only: the dark-mode outline turns Border/Focus. */
  live?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function fillFor(theme: Theme, tone: CardTone): string {
  if (tone === 'brand') return theme.colors.surfaceBrand;
  if (tone === 'sunken') return theme.colors.surfaceSunken;
  return theme.colors.surfaceDefault;
}

function borderFor(theme: Theme, tone: CardTone, live: boolean): string {
  if (tone === 'brand') return brandCardBorder(theme, live);
  if (tone === 'sunken') return theme.colors.surfaceSunken;
  return theme.colors.borderDefault;
}

/** Card: radius 12, 1 px outline or a tonal fill, pressed state on the surface. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  padding,
  tone = 'surface',
  live = false,
  style,
  testID,
}: CardProps) {
  const theme = useTheme();
  const base = {
    borderRadius: theme.radius.card,
    borderColor: borderFor(theme, tone, live),
    padding: padding ?? theme.space[16],
  };
  const fill = fillFor(theme, tone);
  if (!onPress) {
    return (
      <View
        testID={testID}
        // A label reads the card as one element; only rows without controls inside pass one.
        accessible={accessibilityLabel ? true : undefined}
        accessibilityLabel={accessibilityLabel}
        style={[styles.card, base, { backgroundColor: fill }, style]}
      >
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.card,
        base,
        { backgroundColor: pressed && tone !== 'brand' ? theme.colors.surfacePressed : fill },
        pressed && tone === 'brand' ? styles.brandPressed : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const BRAND_PRESSED_OPACITY = 0.85;

const styles = StyleSheet.create({
  card: { borderWidth: 1, alignSelf: 'stretch' },
  brandPressed: { opacity: BRAND_PRESSED_OPACITY },
});
