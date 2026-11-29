import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { haptics } from './haptics';

export interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  testID?: string;
}

const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 32;
const KNOB = 26;
const INSET = (TRACK_HEIGHT - KNOB) / 2;

/** On/off switch from the selection controls board (52 × 32, Status/Success when on), 48 px tap target. */
export function Toggle({ value, onValueChange, disabled = false, accessibilityLabel, testID }: ToggleProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.set(reduceMotion ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 200 }));
  }, [value, reduceMotion, progress]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * (TRACK_WIDTH - KNOB - INSET * 2) }],
  }));

  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onValueChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      testID={testID}
      hitSlop={8}
      style={[
        styles.track,
        {
          backgroundColor: disabled
            ? theme.colors.actionDisabled
            : value
              ? theme.colors.statusSuccess
              : theme.colors.borderStrong,
        },
      ]}
    >
      <Animated.View style={[styles.knob, { backgroundColor: theme.colors.surfaceDefault }, knobStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    padding: INSET,
    justifyContent: 'center',
  },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
});
