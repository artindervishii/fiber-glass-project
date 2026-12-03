import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { useTheme, type ColorName } from '@/theme';

export interface DetailRowProps {
  label: string;
  /** Text value, or a chip/element on the right. */
  value: ReactNode;
  /** Larger figure for the key number of a summary ("New total 8:30 h"). */
  emphasis?: boolean;
  valueColor?: ColorName;
  testID?: string;
}

/** Label left, value right: rows of the summary cards on detail and result screens. */
export function DetailRow({
  label,
  value,
  emphasis = false,
  valueColor = 'textPrimary',
  testID,
}: DetailRowProps) {
  const theme = useTheme();
  const text = typeof value === 'string' || typeof value === 'number';
  return (
    <View
      testID={testID}
      style={[
        styles.row,
        { gap: theme.space[12], paddingVertical: theme.space[4], minHeight: theme.size.touchMinimum },
      ]}
      accessible={text}
      accessibilityLabel={text ? `${label}, ${value}` : undefined}
    >
      <Text variant="bodyDefault" color="textSecondary" style={styles.label}>
        {label}
      </Text>
      {text ? (
        <Text
          variant={emphasis ? 'numeralRow' : 'bodyStrong'}
          color={valueColor}
          align="right"
          style={styles.value}
        >
          {value}
        </Text>
      ) : (
        <View style={styles.element}>{value}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flexShrink: 1 },
  value: { flex: 1 },
  // Row direction: chips set alignSelf, which would override a cross-axis 'flex-end'.
  element: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
});
