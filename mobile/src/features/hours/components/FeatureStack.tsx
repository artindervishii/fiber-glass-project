import { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { motion, useTheme } from '@/theme';

/**
 * Stack for a feature's route folder (`app/hours`, `app/leave`, `app/profile`, …): no native header,
 * app background, push left/right in 250 ms, a dissolve with reduce motion (handoff 4 "Motion").
 * Having a layout makes the folder one route the root layout can guard while signed out.
 */
export function FeatureStack() {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.backgroundApp },
        animation: reduceMotion ? 'fade' : 'slide_from_right',
        animationDuration: motion.push,
      }}
    />
  );
}
