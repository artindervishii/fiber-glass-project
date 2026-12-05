import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, Text } from '@/components';
import { useTheme } from '@/theme';

const BOX = 24;
const BORDER = 2;

export interface CheckboxRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  invalid?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** A 24 px box with its label; the whole row (at least 48 px high) is the target. Checked is the brand ink. */
export function CheckboxRow({
  label,
  checked,
  onChange,
  invalid = false,
  disabled = false,
  testID,
}: CheckboxRowProps) {
  const theme = useTheme();
  const border = invalid
    ? theme.colors.statusDanger
    : checked
      ? theme.colors.actionPrimary
      : disabled
        ? theme.colors.borderDefault
        : theme.colors.borderStrong;
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onChange(!checked);
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.space[12],
          minHeight: theme.size.touchMinimum,
          paddingVertical: theme.space[12],
          paddingHorizontal: theme.space[12],
          borderRadius: theme.radius.control,
          backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
        },
      ]}
    >
      <View
        style={[
          styles.box,
          {
            borderRadius: theme.radius.chip,
            borderColor: border,
            backgroundColor: checked ? theme.colors.actionPrimary : theme.colors.surfaceDefault,
          },
        ]}
      >
        {checked ? <Icon icon={Check} size={theme.size.iconSm} color={theme.colors.actionOnPrimary} /> : null}
      </View>
      <Text variant="bodyStrong" color={disabled ? 'textDisabled' : 'textPrimary'} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  box: { width: BOX, height: BOX, borderWidth: BORDER, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1 },
});
