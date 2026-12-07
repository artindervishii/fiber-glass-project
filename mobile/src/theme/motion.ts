/**
 * Motion (handoff 4 "Motion and haptics", Visual direction): short and purposeful, never decorative.
 * Durations are in milliseconds. With reduce motion, movement becomes a dissolve or an instant change.
 */
export const motion = {
  /** Tab switches, the tab indicator and same-screen changes. */
  standard: 200,
  /** Drill in and back (push left and right). */
  push: 250,
} as const;

/**
 * Control points of the standard curve (fast start, gentle settle) for `Easing.bezier` in React Native's
 * Animated and in Reanimated.
 */
export const MOTION_CURVE = [0.2, 0, 0, 1] as const;
