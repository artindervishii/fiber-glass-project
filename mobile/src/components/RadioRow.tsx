import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { useInListGroup } from './ListGroup';
import { Text } from './Text';

export interface RadioRowProps {
  label: string;
  /** Second line ("Follows your phone setting"). */
  caption?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}

const OUTER = 20;
const INNER = 10;

/** Single-choice row (language, appearance) with the radio from the selection controls board. */
export function RadioRow({ label, caption, selected, onPress, testID }: RadioRowProps) {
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
          minHeight: theme.size.button,
          paddingVertical: theme.space[8],
          backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
        },
        grouped ? { marginHorizontal: -theme.space[16], paddingHorizontal: theme.space[16] } : null,
      ]}
    >
      <View
        style={[
          styles.outer,
          { borderColor: selected ? theme.colors.accentDefault : theme.colors.borderStrong },
        ]}
      >
        {selected ? <View style={[styles.inner, { backgroundColor: theme.colors.accentDefault }]} /> : null}
      </View>
      <View style={styles.texts}>
        <Text variant="bodyStrong">{label}</Text>
        {caption ? (
          <Text variant="labelCaption" color="textTertiary">
            {caption}
          </Text>
        ) : null}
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
