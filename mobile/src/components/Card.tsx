import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Default 16 (list rows); pass 0 for grouped lists that pad their rows. */
  padding?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Card surface: Surface/Default, 1 px Border/Default, radius 16, no shadow (handoff 1). Pressed: Surface/Pressed. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  padding,
  style,
  testID,
}: CardProps) {
  const theme = useTheme();
  const base = {
    borderRadius: theme.radius.card,
    borderColor: theme.colors.borderDefault,
    padding: padding ?? theme.space[16],
  };
  if (!onPress) {
    return (
      <View
        testID={testID}
        // A label reads the card as one element; only rows without controls inside pass one.
        accessible={accessibilityLabel ? true : undefined}
        accessibilityLabel={accessibilityLabel}
        style={[styles.card, base, { backgroundColor: theme.colors.surfaceDefault }, style]}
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
        { backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, alignSelf: 'stretch' },
});
