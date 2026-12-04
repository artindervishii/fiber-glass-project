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

const TRACK_WIDTH = 48;
const TRACK_HEIGHT = 28;
const KNOB = 22;
const INSET = (TRACK_HEIGHT - KNOB) / 2;

/**
 * On/off switch: 48 × 28, the brand ink when on (navy, off-white in dark mode), the control border when off;
 * 48 px tap target through the hit slop. Moves in 150 ms, instantly with reduce motion.
 */
export function Toggle({ value, onValueChange, disabled = false, accessibilityLabel, testID }: ToggleProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);
  const slop = (theme.size.touchMinimum - TRACK_HEIGHT) / 2;
  // The knob stays light on the grey track when off, and takes the label colour of the primary when on.
  const knobOff = theme.scheme === 'dark' ? theme.colors.textPrimary : theme.colors.surfaceDefault;

  useEffect(() => {
    progress.set(reduceMotion ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 150 }));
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
      hitSlop={{ top: slop, bottom: slop }}
      style={[
        styles.track,
        {
          backgroundColor: disabled
            ? theme.colors.actionDisabled
            : value
              ? theme.colors.actionPrimary
              : theme.colors.borderStrong,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.knob,
          { backgroundColor: value && !disabled ? theme.colors.actionOnPrimary : knobOff },
          knobStyle,
        ]}
      />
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
