import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ChoiceChip, Text } from '@/components';
import { useTheme } from '@/theme';
import { FieldMessage } from './FieldMessage';

export interface ChoiceGridProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string;
  testID?: string;
}

/** Width in dp, divided by the font scale, below which the choices stack one per row. */
const TWO_COLUMNS_MIN_WIDTH = 340;

/** One-tap choices two per row, one per row on narrow screens or large text (correction reason, leave type). */
export function ChoiceGrid<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  testID,
}: ChoiceGridProps<T>) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const perRow = width / Math.max(fontScale, 1) >= TWO_COLUMNS_MIN_WIDTH ? 2 : 1;
  const rows: (typeof options)[] = [];
  for (let i = 0; i < options.length; i += perRow) rows.push(options.slice(i, i + perRow));
  return (
    <View
      style={{ gap: theme.space[6] }}
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      <Text variant="labelField">{label}</Text>
      <View style={{ gap: theme.space[8] }}>
        {rows.map((row) => (
          <View key={row.map((o) => o.value).join('-')} style={[styles.row, { gap: theme.space[8] }]}>
            {row.map((option) => (
              <ChoiceChip
                key={option.value}
                label={option.label}
                selected={value === option.value}
                onPress={() => onChange(option.value)}
                testID={testID ? `${testID}-${option.value}` : undefined}
              />
            ))}
            {row.length < perRow ? <View style={styles.flex} /> : null}
          </View>
        ))}
      </View>
      {error ? <FieldMessage message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
});
