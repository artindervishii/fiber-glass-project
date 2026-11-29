import * as Haptics from 'expo-haptics';

function run(effect: () => Promise<void>): void {
  effect().catch((error: unknown) => {
    // Haptics are best effort (unsupported device, power saving); never block the action.
    if (__DEV__) console.warn('Haptic feedback failed', error);
  });
}

/** Feedback rules from design/handoff/4-behaviour.md: light on press, success on start/stop/submit, warning on errors. */
export const haptics = {
  light: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  selection: () => run(() => Haptics.selectionAsync()),
};
