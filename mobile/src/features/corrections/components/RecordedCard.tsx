import { Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components';
import { useTheme, type ColorName } from '@/theme';

export interface RecordedValue {
  label: string;
  value: string;
  color?: ColorName;
}

/** Read-only recorded values above the correction form ("Recorded · Thu, 26 Nov 2026"). */
export function RecordedCard({ title, values }: { title: string; values: readonly RecordedValue[] }) {
  const theme = useTheme();
  return (
    <View
      testID="correction-recorded"
      style={[
        styles.card,
        {
          gap: theme.space[8],
          paddingVertical: theme.space[12],
          paddingHorizontal: theme.space[16],
          borderRadius: theme.radius.card,
          borderColor: theme.colors.borderDefault,
          backgroundColor: theme.colors.surfaceSunken,
        },
      ]}
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <Text variant="labelSection" color="textTertiary" style={styles.flex}>
          {title}
        </Text>
        <Icon icon={Lock} size={16} color={theme.colors.textTertiary} />
      </View>
      <View style={[styles.row, { gap: theme.space[12] }]}>
        {values.map((item) => (
          <View
            key={item.label}
            style={styles.flex}
            accessible
            accessibilityLabel={`${item.label} ${item.value}`}
          >
            <Text variant="labelCaption" color="textTertiary">
              {item.label}
            </Text>
            <Text variant="bodyStrong" color={item.color ?? 'textPrimary'}>
              {item.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
