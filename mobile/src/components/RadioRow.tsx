import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { useInListGroup } from './ListGroup';
import { Text } from './Text';

export interface RadioRowProps {
  label: string;
  /** Second line ("English", "Follows your phone setting"). */
  caption?: string;
  selected: boolean;
  onPress: () => void;
  /** Element before the label (e.g. a language code tile or an icon). */
  leading?: ReactNode;
  testID?: string;
}

const OUTER = 22;
const INNER = 10;

/** Single-choice list row (language, appearance) with the radio at the trailing edge, as on the profile screens. */
export function RadioRow({ label, caption, selected, onPress, leading, testID }: RadioRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (!selected) haptics.selection();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={[label, caption].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.space[12],
          minHeight: theme.size.button + theme.space[8],
          paddingVertical: theme.space[12],
          backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
        },
        grouped ? { marginHorizontal: -theme.space[16], paddingHorizontal: theme.space[16] } : null,
      ]}
    >
      {leading}
      <View style={styles.texts}>
        <Text variant="bodyStrong">{label}</Text>
        {caption ? (
          <Text variant="labelCaption" color="textTertiary">
            {caption}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.outer,
          { borderColor: selected ? theme.colors.accentDefault : theme.colors.borderStrong },
        ]}
      >
        {selected ? <View style={[styles.inner, { backgroundColor: theme.colors.accentDefault }]} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  outer: {
    width: OUTER,
    height: OUTER,
    borderRadius: OUTER / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: { width: INNER, height: INNER, borderRadius: INNER / 2 },
  texts: { flex: 1 },
});
