import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { Text } from './Text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

const TRACK_HEIGHT = 40;
const TRACK_PADDING = 3;

/**
 * Week / Month switch: a 40 px tonal track (48 px touch height through the hit slop) with the selected
 * segment on the card surface and a 1 px outline. No shadow.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const slop = (theme.size.touchMinimum - TRACK_HEIGHT) / 2;
  const selectedFill = theme.scheme === 'dark' ? theme.colors.surfaceRaised : theme.colors.surfaceDefault;
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          height: TRACK_HEIGHT,
          borderRadius: theme.radius.control,
          padding: TRACK_PADDING,
          backgroundColor: theme.colors.surfaceSunken,
          marginVertical: slop,
        },
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (selected) return;
              haptics.selection();
              onChange(option.value);
            }}
            hitSlop={{ top: slop + TRACK_PADDING, bottom: slop + TRACK_PADDING }}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={[
              styles.segment,
              {
                borderRadius: theme.radius.control - TRACK_PADDING + 1,
                paddingHorizontal: theme.space[8],
                borderColor: selected ? theme.colors.borderDefault : 'transparent',
                backgroundColor: selected ? selectedFill : undefined,
              },
            ]}
          >
            <Text variant="labelField" color={selected ? 'textPrimary' : 'textSecondary'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignSelf: 'stretch' },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
