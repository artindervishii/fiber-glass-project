import { Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, Text } from '@/components';
import { formatDuration } from '@/i18n/format';
import { useTheme } from '@/theme';
import { FieldMessage } from '@/features/hours/components/FieldMessage';

export interface BreakStepperProps {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
  step: number;
  max: number;
  error?: string;
  testID?: string;
}

/** "Break in total" field: minus, the value, plus (hours/request-correction). */
export function BreakStepper({ label, minutes, onChange, step, max, error, testID }: BreakStepperProps) {
  const theme = useTheme();
  const { t } = useTranslation('corrections');
  const value = t('form.breakValue', { value: formatDuration(minutes) });
  return (
    <View style={{ gap: theme.space[6] }} testID={testID}>
      <Text variant="labelField">{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment') onChange(Math.min(max, minutes + step));
          if (event.nativeEvent.actionName === 'decrement') onChange(Math.max(0, minutes - step));
        }}
        style={[
          styles.field,
          {
            minHeight: theme.size.input,
            borderRadius: theme.radius.control,
            borderColor: error ? theme.colors.statusDangerText : theme.colors.borderStrong,
            borderWidth: error ? 2 : 1,
            backgroundColor: theme.colors.surfaceDefault,
          },
        ]}
      >
        <StepButton
          icon={Minus}
          label={t('form.breakLess')}
          disabled={minutes <= 0}
          onPress={() => onChange(Math.max(0, minutes - step))}
          testID={testID ? `${testID}-minus` : undefined}
        />
        <Text
          variant="labelButton"
          align="center"
          style={styles.flex}
          testID={testID ? `${testID}-value` : undefined}
        >
          {value}
        </Text>
        <StepButton
          icon={Plus}
          label={t('form.breakMore')}
          disabled={minutes >= max}
          onPress={() => onChange(Math.min(max, minutes + step))}
          testID={testID ? `${testID}-plus` : undefined}
        />
      </View>
      {error ? <FieldMessage message={error} /> : null}
    </View>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.step,
        {
          width: theme.size.input,
          height: theme.size.input - 2,
          borderRadius: theme.radius.control,
          backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
        },
      ]}
    >
      <Icon
        icon={icon}
        size={theme.size.icon}
        color={disabled ? theme.colors.textDisabled : theme.colors.textPrimary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  step: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
