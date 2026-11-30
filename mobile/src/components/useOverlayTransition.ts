import { useEffect, useState } from 'react';
import { Easing, runOnJS, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

/**
 * Keeps an overlay mounted while it animates out. `progress` runs 0 → 1 on show and back on hide; the
 * overlay unmounts once the hide animation finishes.
 */
export function useOverlayTransition(
  visible: boolean,
  durationMs: number,
): { mounted: boolean; progress: SharedValue<number> } {
  const [mounted, setMounted] = useState(visible);
  // Mount in the same render that shows the overlay (render-phase update, no effect round trip).
  if (visible && !mounted) setMounted(true);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      progress.set(withTiming(1, { duration: durationMs, easing: Easing.out(Easing.cubic) }));
    } else {
      progress.set(
        withTiming(0, { duration: durationMs, easing: Easing.in(Easing.cubic) }, (done) => {
          if (done) runOnJS(setMounted)(false);
        }),
      );
    }
  }, [visible, durationMs, progress]);

  return { mounted: mounted || visible, progress };
}
