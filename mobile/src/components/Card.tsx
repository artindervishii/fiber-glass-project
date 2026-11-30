import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { haptics } from './haptics';

/** `surface`: the white list card. `brand`: the navy card (leave balance; the Home hero follows the same rule). */
export type CardTone = 'surface' | 'brand';

/**
 * 1 px outline of a navy brand card. Light draws it in the fill colour, so it disappears; dark outlines the
 * card in Border/Default, or Border/Focus while something is live (design/screens/dark/home-*, leave-overview).
 */
export function brandCardBorder(theme: Theme, live = false): string {
  if (theme.scheme !== 'dark') return theme.colors.surfaceBrand;
  return live ? theme.colors.borderFocus : theme.colors.borderDefault;
}

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Default 16 (list rows); pass 0 for grouped lists that pad their rows. */
  padding?: number;
  tone?: CardTone;
  /** Brand tone only: the dark-mode outline turns Border/Focus (a running timer). */
  live?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Card surface (handoff 1): 1 px outline, radius 16, no shadow. `surface`: Surface/Default with Border/Default,
 * Surface/Pressed when pressed. `brand`: Surface/Brand with the brand outline.
 */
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
  const brand = tone === 'brand';
  const base = {
    borderRadius: theme.radius.card,
    borderColor: brand ? brandCardBorder(theme, live) : theme.colors.borderDefault,
    padding: padding ?? theme.space[16],
  };
  const fill = brand ? theme.colors.surfaceBrand : theme.colors.surfaceDefault;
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
        // Surface/Pressed belongs to the white card; a pressed brand card dims instead.
        { backgroundColor: pressed && !brand ? theme.colors.surfacePressed : fill },
        pressed && brand ? styles.brandPressed : null,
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
