import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, Text } from '@/components';
import { useTheme, withWeight } from '@/theme';

export interface PeriodNavigatorProps {
  /** "KW 48 · 23 – 29 Nov" or "November 2026". */
  label: string;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  canGoNext: boolean;
  testID?: string;
}

/** Previous / next row above the summary card (hours/week, hours/month). */
export function PeriodNavigator({
  label,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  canGoNext,
  testID,
}: PeriodNavigatorProps) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { minHeight: theme.size.touchMinimum }]} testID={testID}>
      <Arrow icon={ChevronLeft} label={previousLabel} onPress={onPrevious} testID="period-previous" />
      <Text
        variant="bodyInput"
        style={[styles.flex, withWeight('bodyInput', 700)]}
        align="center"
        numberOfLines={1}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {label}
      </Text>
      <Arrow
        icon={ChevronRight}
        label={nextLabel}
        onPress={onNext}
        disabled={!canGoNext}
        testID="period-next"
      />
    </View>
  );
}

function Arrow({
  icon,
  label,
  onPress,
  disabled = false,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.arrow,
        {
          width: theme.size.touchMinimum,
          height: theme.size.touchMinimum,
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
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  arrow: { alignItems: 'center', justifyContent: 'center' },
});
