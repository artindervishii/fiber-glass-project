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

const TRACK_PADDING = 2;
const SEGMENT_RADIUS = 10;

/** Week / Month switch: 48 high sunken track, raised selected segment with a soft shadow. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  // As drawn in dark mode (dark/hours-week): an outlined track and a Surface/Pressed selected segment.
  // In light mode the white segment with its shadow stands out on the sunken track by itself.
  const dark = theme.scheme === 'dark';
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          height: theme.size.touchMinimum,
          borderRadius: theme.radius.control,
          padding: dark ? TRACK_PADDING - 1 : TRACK_PADDING, // the outline takes 1 px
          backgroundColor: theme.colors.surfaceSunken,
          ...(dark ? { borderWidth: 1, borderColor: theme.colors.borderDefault } : null),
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
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={[
              styles.segment,
              { borderRadius: SEGMENT_RADIUS },
              selected
                ? dark
                  ? { backgroundColor: theme.colors.surfacePressed }
                  : {
                      backgroundColor: theme.colors.surfaceDefault,
                      boxShadow: theme.elevation.segmentSelected,
                    }
                : null,
            ]}
          >
            <Text variant="labelControl" color={selected ? 'textPrimary' : 'textSecondary'} numberOfLines={1}>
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
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
