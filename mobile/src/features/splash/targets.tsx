import { useCallback, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewProps, ViewStyle } from 'react-native';
import Animated, {
  measure,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
} from 'react-native-reanimated';

import {
  markTargetLaidOut,
  splashHidesLogo,
  splashReveal,
  splashTarget,
  splashTargetId,
  splashTick,
  type SplashRevealTrack,
  type SplashTargetId,
} from './store';

interface SplashTargetProps {
  id: SplashTargetId;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Marks the part of a screen the splash hands off to. While the splash runs it measures its window position
 * on every frame, so the hand-off lands on the real spot whatever the safe area, language or banners above.
 * The sign-in logo stays hidden while the moving lockup stands in for it.
 */
export function SplashTarget({ id, children, style }: SplashTargetProps) {
  const ref = useAnimatedRef<Animated.View>();
  useAnimatedReaction(
    () => splashTick.value,
    (tick, previous) => {
      if (tick === previous || splashTargetId.value !== id) return;
      const m = measure(ref);
      if (m && m.width > 0 && m.height > 0)
        splashTarget.value = { x: m.pageX, y: m.pageY, w: m.width, h: m.height };
    },
  );
  const hidden = useAnimatedStyle(() => ({
    opacity: id === 'signInLogo' && splashHidesLogo.value === 1 ? 0 : 1,
  }));
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0) markTargetLaidOut(id);
    },
    [id],
  );
  return (
    <Animated.View ref={ref} onLayout={onLayout} collapsable={false} style={[style, hidden]}>
      {children}
    </Animated.View>
  );
}

/** Fade and rise of a destination part during the hand-off; everything in place when no splash runs. */
export function useSplashReveal(track: SplashRevealTrack) {
  return useAnimatedStyle(() => {
    const r = splashReveal.value;
    let opacity = 1;
    let rise = 0;
    switch (track) {
      case 'signInHeader':
        opacity = r.headerOpacity;
        rise = r.headerRise;
        break;
      case 'signInContent':
        opacity = r.sheetOpacity;
        rise = r.sheetRise;
        break;
      case 'homeGreeting':
        opacity = r.greeting;
        break;
      case 'homeContent':
        opacity = r.items[0]!.opacity;
        rise = r.items[0]!.rise;
        break;
      case 'homeFooter':
        opacity = r.items[1]!.opacity;
        rise = r.items[1]!.rise;
        break;
      case 'homeTabBar':
        opacity = r.items[3]!.opacity;
        rise = r.items[3]!.rise;
        break;
    }
    return { opacity, transform: [{ translateY: rise }] };
  });
}

interface SplashRevealProps extends ViewProps {
  track: SplashRevealTrack;
}

/** A view that fades and rises in with the hand-off (see useSplashReveal). */
export function SplashReveal({ track, style, ...props }: SplashRevealProps) {
  const reveal = useSplashReveal(track);
  return <Animated.View {...props} style={[style, reveal]} />;
}
