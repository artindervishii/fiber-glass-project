import { StyleSheet, View } from 'react-native';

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

/** One-tap choices two per row (correction reason, leave type). */
export function ChoiceGrid<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  testID,
}: ChoiceGridProps<T>) {
  const theme = useTheme();
  const rows: (typeof options)[] = [];
  for (let i = 0; i < options.length; i += 2) rows.push(options.slice(i, i + 2));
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
            {row.length === 1 ? <View style={styles.flex} /> : null}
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
