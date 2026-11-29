import { useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { withAlpha } from '@/theme';

interface SpinnerProps {
  /** Default 24 (buttons); 20 in compact places. */
  size?: number;
  /** Arc colour; the track is the same colour at 30 %. */
  color: string;
  accessibilityLabel?: string;
}

/** Ring spinner from the design (track + 90° arc). Keeps spinning with reduce motion: it is status, not decoration. */
export function Spinner({ size = 24, color, accessibilityLabel }: SpinnerProps) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.set(withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(rotation);
  }, [rotation]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const stroke = Math.max(2, size / 8);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const track = color.length === 7 ? withAlpha(color, 0.3) : color;

  return (
    <Animated.View
      style={[{ width: size, height: size }, animatedStyle]}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference / 4} ${circumference}`}
        />
      </Svg>
    </Animated.View>
  );
}
