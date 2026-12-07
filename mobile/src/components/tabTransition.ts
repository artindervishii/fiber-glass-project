import type { BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { Easing } from 'react-native';

import { motion, MOTION_CURVE, space } from '@/theme';

type TabTransition = Pick<
  BottomTabNavigationOptions,
  'animation' | 'transitionSpec' | 'sceneStyleInterpolator'
>;
type SceneStyleInterpolator = NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']>;

/** How far a tab's content travels while it fades. */
export const TAB_SHIFT_DISTANCE = space[24];

/**
 * The outgoing tab fades and moves a little towards the side it leaves by; the incoming one arrives from
 * the side of its place in the bar. Progress is -1 for tabs left of the active one, 0 for the active
 * one and 1 for tabs to its right.
 */
export const forSubtleShift: SceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-TAB_SHIFT_DISTANCE, 0, TAB_SHIFT_DISTANCE],
        }),
      },
    ],
  },
});

/** Tab switch: a 200 ms fade with a small shift; a plain dissolve with reduce motion. */
export function tabTransition(reduceMotion: boolean): TabTransition {
  if (reduceMotion) return { animation: 'fade' };
  return {
    animation: 'shift',
    transitionSpec: {
      animation: 'timing',
      config: { duration: motion.standard, easing: Easing.bezier(...MOTION_CURVE) },
    },
    sceneStyleInterpolator: forSubtleShift,
  };
}
