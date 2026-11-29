import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, withAlpha, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

/**
 * - `brand`: on the navy hero card (white text on Overlay/On Brand Chip);
 * - `onWarning`: on the orange break hero (navy text on navy 14 %);
 * - the rest are the subtle fills from board 2.
 */
export type StatusChipTone = 'brand' | 'onWarning' | 'success' | 'warning' | 'danger' | 'neutral' | 'accent';

export interface StatusChipProps {
  label: string;
  tone: StatusChipTone;
  /** Status is never colour alone: always pass an icon. */
  icon: LucideIcon;
  iconFilled?: boolean;
  /** Icon colour override (e.g. Status/Live Dot in the Working chip). */
  iconColor?: ColorName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const TONES: Record<Exclude<StatusChipTone, 'onWarning'>, { fill: ColorName; text: ColorName }> = {
  brand: { fill: 'overlayOnBrandChip', text: 'textOnBrand' },
  success: { fill: 'statusSuccessSubtle', text: 'statusSuccessText' },
  warning: { fill: 'statusWarningSubtle', text: 'statusWarningText' },
  danger: { fill: 'statusDangerSubtle', text: 'statusDangerText' },
  neutral: { fill: 'statusNeutralSubtle', text: 'textSecondary' },
  accent: { fill: 'accentSubtle', text: 'textAccent' },
};

const ON_WARNING_ALPHA = 0.14;

/** Non-interactive status label: 28 high, radius 8, 16 px icon + FG/Label/Section. */
export function StatusChip({ label, tone, icon, iconFilled, iconColor, style, testID }: StatusChipProps) {
  const theme = useTheme();
  const fill =
    tone === 'onWarning'
      ? withAlpha(theme.colors.brandNavy, ON_WARNING_ALPHA)
      : theme.colors[TONES[tone].fill];
  const text: ColorName = tone === 'onWarning' ? 'brandNavy' : TONES[tone].text;
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.chip,
        {
          minHeight: theme.size.statusChip,
          borderRadius: theme.radius.chip,
          paddingLeft: theme.space[8],
          paddingRight: tone === 'brand' || tone === 'onWarning' ? theme.space[12] : theme.space[8] + 2,
          gap: theme.space[6],
          backgroundColor: fill,
        },
        style,
      ]}
    >
      <Icon icon={icon} filled={iconFilled} size={16} color={theme.colors[iconColor ?? text]} />
      <Text variant="labelSection" color={text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
