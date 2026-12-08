import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated as CoreAnimated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { runOnUI, useReducedMotion } from 'react-native-reanimated';

import { useSessionStore } from '@/features/auth/session';
import type { SessionStatus } from '@/features/auth/types';
import { useTheme, type Theme } from '@/theme';

import { splashDebug } from './debug';
import { splashGeometry } from './geometry';
import { StaticLockup } from './Lockup';
import { REDUCED } from './spec';
import { SplashOverlay, type SplashColors } from './SplashOverlay';
import {
  REVEAL_IDLE,
  splashClock,
  splashHidesLogo,
  splashReady,
  splashReveal,
  splashTargetId,
  TARGET_OF,
  useSplashStore,
} from './store';
import { splashTimeline, type SplashDestination, type SplashVariant } from './timeline';
import { chooseSplashVariant, currentBuild, registerSplashSignOut, rememberFirstLaunch } from './variant';

/** The splash plays once per cold start; a re-created Android activity in the same process gets none. */
let played = false;

/**
 * Start-up, before the first render: the native launch frame leaves without its own fade (the first animated
 * frame is identical to it), and nothing that waits for the splash starts underneath it.
 */
export function prepareSplash(): void {
  registerSplashSignOut();
  // Expo Go shows its own loading screen instead of the app's launch frame.
  if (!isRunningInExpoGo()) SplashScreen.setOptions({ fade: false, duration: 0 });
  if (!played) useSplashStore.setState({ phase: 'running' });
}

function hideLaunchFrame(): Promise<void> {
  return SplashScreen.hideAsync().catch((error: unknown) => {
    console.warn('Hiding the launch frame failed', error);
  });
}

export function destinationFor(status: SessionStatus): SplashDestination | null {
  switch (status) {
    case 'signedOut':
    case 'locked':
      return 'signIn';
    case 'signedIn':
      return 'home';
    case 'mustChangePassword':
      return 'none';
    default:
      return null;
  }
}

/**
 * The sign-in logo's colours (Logo `onLight` in light theme, `onBrand` in dark), for the hand-off. Its accent
 * fibre is orange in both, so the splash's orange core stays orange as it lands.
 */
export function splashColors(theme: Theme): SplashColors {
  const c = theme.colors;
  const onBrand = theme.scheme === 'dark';
  const ink = onBrand ? c.textOnBrand : c.brandNavy;
  return {
    navy: c.brandNavy,
    light: c.brandFiberCyan,
    accent: c.brandSafetyOrange,
    white: c.brandWhite,
    card: c.surfaceDefault,
    logoInk: ink,
    logoCentre: onBrand ? c.brandFiberCyan : c.accentDefault,
    logoAccent: c.brandSafetyOrange,
  };
}

interface StaticSplashProps {
  W: number;
  H: number;
  colors: SplashColors;
  ready: boolean;
  onFinished: () => void;
}

/** The static fallback: the finished lockup on navy, dissolving once the app is ready. */
function StaticSplash({ W, H, colors, ready, onFinished }: StaticSplashProps) {
  const G = splashGeometry(W, H);
  // React Native's own Animated: this fallback must not depend on the worklet runtime the overlay uses.
  const [opacity] = useState(() => new CoreAnimated.Value(1));
  useEffect(() => {
    // The animation may have stopped mid hand-off: put the screen underneath back in place.
    splashReveal.value = REVEAL_IDLE;
    splashHidesLogo.value = 0;
  }, []);
  useEffect(() => {
    if (!ready) return;
    CoreAnimated.timing(opacity, { toValue: 0, duration: REDUCED.exit, useNativeDriver: true }).start(() =>
      onFinished(),
    );
  }, [ready, opacity, onFinished]);
  return (
    <CoreAnimated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.navy, opacity }]}
      onLayout={() => requestAnimationFrame(() => void hideLaunchFrame())}
      testID="splash-static"
    >
      <View style={[styles.abs, { left: G.lockX, top: G.lockY }]}>
        <StaticLockup scale={G.k} colors={colors} />
      </View>
    </CoreAnimated.View>
  );
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

class SplashBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('The splash animation failed; showing the static splash', error);
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

interface SplashHostProps {
  /** Fonts are loaded and the session is known: the app tree is mounted underneath. */
  appReady: boolean;
}

/**
 * Plays the splash over the starting app: picks the version, learns the destination from the session, waits
 * for that screen's target to be laid out, and leaves once the hand-off is done.
 */
export function SplashHost({ appReady }: SplashHostProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const [variant] = useState<SplashVariant | null>(() => {
    if (played) return null;
    played = true;
    const build = currentBuild();
    const chosen = splashDebug.variant ?? chooseSplashVariant({ reduceMotion, now: new Date(), build });
    if (chosen === 'first') rememberFirstLaunch(new Date(), build);
    return chosen;
  });
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const status = useSessionStore((s) => s.status);
  const laidOut = useSplashStore((s) => s.laidOut);
  const phase = useSplashStore((s) => s.phase);
  const colors = useMemo(() => splashColors(theme), [theme]);

  const dest = destinationFor(status);
  const targetId = dest ? TARGET_OF[dest] : null;
  const ready = appReady && dest !== null && (targetId === null || Boolean(laidOut[targetId]));

  useEffect(() => {
    splashTargetId.value = targetId ?? '';
  }, [targetId]);

  useEffect(() => {
    if (!ready) return;
    if (splashDebug.slowMs <= 0) {
      splashReady.value = true;
      return;
    }
    const timer = setTimeout(() => {
      splashReady.value = true;
    }, splashDebug.slowMs);
    return () => clearTimeout(timer);
  }, [ready]);

  // No splash this time: leave the launch frame once the app is ready, as before.
  useEffect(() => {
    if (variant === null && appReady) {
      useSplashStore.setState({ phase: 'done' });
      void hideLaunchFrame();
    }
  }, [variant, appReady]);

  const finish = useCallback(() => useSplashStore.setState({ phase: 'done' }), []);
  const start = useCallback(() => {
    void hideLaunchFrame().then(() =>
      runOnUI(() => {
        'worklet';
        splashClock.value = { ...splashClock.value, started: true };
      })(),
    );
  }, []);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ W: width, H: height });
  }, []);

  const T = useMemo(() => (variant ? splashTimeline(variant) : null), [variant]);
  const G = useMemo(() => (size ? splashGeometry(size.W, size.H) : null), [size]);

  if (variant === null || phase === 'done' || !T) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={onLayout}>
      {G ? (
        <SplashBoundary
          fallback={<StaticSplash W={G.W} H={G.H} colors={colors} ready={ready} onFinished={finish} />}
        >
          <SplashOverlay
            G={G}
            T={T}
            dest={dest ?? 'none'}
            colors={colors}
            heroRadius={theme.radius.card}
            freezeAt={splashDebug.freezeAt}
            freezeInHandoff={splashDebug.freezeInHandoff}
            onFirstFrame={start}
            onFinished={finish}
          />
        </SplashBoundary>
      ) : null}
    </View>
  );
}

/** Keeps the app underneath away from screen readers while the splash covers it. */
export function SplashA11yGate({ children }: { children: ReactNode }) {
  const covered = useSplashStore((s) => s.phase === 'running');
  return (
    <View
      style={styles.fill}
      accessibilityElementsHidden={covered}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  fill: { flex: 1 },
});
