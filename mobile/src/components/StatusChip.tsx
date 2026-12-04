import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

/**
 * Semantic tones: `success`, `warning`, `danger`, `neutral` and `accent` (information). `brand` and
 * `onWarning` are earlier names for the chips on the Home card; they draw `neutral` and `warning`.
 */
export type StatusChipTone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent' | 'brand' | 'onWarning';

export interface StatusChipProps {
  label: string;
  tone: StatusChipTone;
  /** An icon that helps recognise the status; without one the chip shows a small dot. */
  icon?: LucideIcon;
  iconFilled?: boolean;
  /** Icon or dot colour override (e.g. Status/Live Dot in the Working chip). */
  iconColor?: ColorName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent';

const TONES: Record<Tone, { fill: ColorName; text: ColorName; mark: ColorName }> = {
  success: { fill: 'statusSuccessSubtle', text: 'statusSuccessText', mark: 'statusSuccess' },
  warning: { fill: 'statusWarningSubtle', text: 'statusWarningText', mark: 'statusWarning' },
  danger: { fill: 'statusDangerSubtle', text: 'statusDangerText', mark: 'statusDanger' },
  neutral: { fill: 'statusNeutralSubtle', text: 'textSecondary', mark: 'statusNeutral' },
  accent: { fill: 'accentSubtle', text: 'textAccentOnSubtle', mark: 'accentDefault' },
};

function toneOf(tone: StatusChipTone): Tone {
  if (tone === 'brand') return 'neutral';
  if (tone === 'onWarning') return 'warning';
  return tone;
}

const DOT = 8;

/** Non-interactive status label: a subtle tint, a dot or small icon, and the text. Never colour alone. */
export function StatusChip({ label, tone, icon, iconFilled, iconColor, style, testID }: StatusChipProps) {
  const theme = useTheme();
  const spec = TONES[toneOf(tone)];
  const markColor = theme.colors[iconColor ?? (icon ? spec.text : spec.mark)];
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
          paddingHorizontal: theme.space[8],
          gap: theme.space[6],
          backgroundColor: theme.colors[spec.fill],
        },
        style,
      ]}
    >
      {icon ? (
        <Icon icon={icon} filled={iconFilled} size={theme.size.iconSm} color={markColor} />
      ) : (
        <View style={[styles.dot, { backgroundColor: markColor }]} />
      )}
      <Text variant="labelSection" color={spec.text} numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  label: { flexShrink: 1 },
});
