import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { useInListGroup } from './ListGroup';
import { Text } from './Text';
import { Toggle } from './Toggle';

export type SettingsControl = 'chevron' | 'toggle' | 'none';

export interface SettingsRowProps {
  icon: LucideIcon;
  label: string;
  /** Second line under the label ("On"). */
  caption?: string;
  /** Current value on the right ("English", "1.0.0 (124)"). */
  value?: string;
  control?: SettingsControl;
  /** For `toggle`. */
  toggleValue?: boolean;
  onToggle?: (value: boolean) => void;
  /** For `chevron` rows (or a tappable `none` row). */
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

/**
 * Settings row: a text-size icon, the label (and caption), the value and a chevron or switch. Inside a
 * ListGroup it is a plain 56 px row; on its own it draws its own outlined card.
 */
export function SettingsRow({
  icon,
  label,
  caption,
  value,
  control = 'chevron',
  toggleValue = false,
  onToggle,
  onPress,
  disabled = false,
  testID,
}: SettingsRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();

  const content = (pressed: boolean) => (
    <View
      style={[
        styles.row,
        { gap: theme.space[12], minHeight: theme.size.listRow, paddingVertical: theme.space[8] },
        grouped
          ? null
          : {
              borderWidth: 1,
              borderRadius: theme.radius.card,
              borderColor: theme.colors.borderDefault,
              paddingHorizontal: theme.space[16],
              minHeight: theme.size.listRow,
            },
        grouped
          ? null
          : { backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault },
      ]}
    >
      <Icon
        icon={icon}
        size={theme.size.iconMd}
        color={theme.colors[disabled ? 'textDisabled' : 'textSecondary']}
      />
      <View style={styles.texts}>
        <Text variant="bodyStrong" color={disabled ? 'textDisabled' : 'textPrimary'}>
          {label}
        </Text>
        {caption ? (
          <Text variant="labelCaption" color="textSecondary">
            {caption}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="valueSetting" color="textSecondary" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {control === 'chevron' ? (
        <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
      ) : null}
      {control === 'toggle' ? (
        <Toggle
          value={toggleValue}
          onValueChange={(next) => onToggle?.(next)}
          disabled={disabled}
          accessibilityLabel={label}
          testID={testID ? `${testID}-toggle` : undefined}
        />
      ) : null}
    </View>
  );

  if (control === 'toggle' || !onPress) {
    return (
      <View
        testID={testID}
        accessible={control !== 'toggle'}
        accessibilityLabel={[label, caption, value].filter(Boolean).join(', ')}
      >
        {content(false)}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[label, value].filter(Boolean).join(', ')}
      style={({ pressed }) =>
        grouped
          ? {
              marginHorizontal: -theme.space[16],
              paddingHorizontal: theme.space[16],
              backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
            }
          : null
      }
    >
      {({ pressed }) => content(!grouped && pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
  value: { flexShrink: 1, maxWidth: '45%' },
});
