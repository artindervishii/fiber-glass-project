import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Platform, Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  runOnJS,
  runOnUI,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { advanceClock, skipClock } from './clock';
import { ringArcPath, trimmedPath } from './curves';
import { lerp } from './easing';
import { splashFrame, type SplashFrame } from './frame';
import type { SplashGeometry } from './geometry';
import { FittedSvg, StaticLockup, SYMBOL_PAD, type LockupColors } from './Lockup';
import { LOCKUP, STRAND, SYMBOL } from './spec';
import {
  REVEAL_IDLE,
  splashClock,
  splashHidesLogo,
  splashReady,
  splashReveal,
  splashTarget,
  splashTick,
} from './store';
import type { SplashDestination, SplashTimeline } from './timeline';
import { liveWordmarkScale, WORDMARK_BOX, WORDMARK_LEAD, WORDMARK_TAIL } from './wordmark';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Colours of the splash and of the screens it hands off to (all from the theme). */
export interface SplashColors extends LockupColors {
  navy: string;
  /** Home: the hero card's surface. */
  card: string;
  /** Sign-in: the logo's own colours there. */
  logoInk: string;
  logoCentre: string;
  logoAccent: string;
}

export interface SplashOverlayProps {
  G: SplashGeometry;
  T: SplashTimeline;
  dest: SplashDestination;
  colors: SplashColors;
  heroRadius: number;
  /** Dev only: stop the clock here, or this far into the hand-off (−1 when off). */
  freezeAt: number;
  freezeInHandoff: number;
  /** The overlay has drawn its first frame: navy and the centre light, as the launch frame. */
  onFirstFrame: () => void;
  onFinished: () => void;
}

const GRID_C = SYMBOL.grid / 2;
const PATH_NONE = 'M0 0';

/** Radial halo from the light's colour to transparent, as the prototype draws them. */
function Glow({ id, color }: { id: string; color: string }) {
  return (
    <RadialGradient id={id} cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
      <Stop offset="0" stopColor={color} stopOpacity={0.9} />
      <Stop offset="0.4" stopColor={color} stopOpacity={0.28} />
      <Stop offset="1" stopColor={color} stopOpacity={0} />
    </RadialGradient>
  );
}

function mix(progress: number, from: string, to: string): string {
  'worklet';
  // Linear blend, like the opacity dissolves around it (Reanimated's default gamma of 2.2 turns navy grey at once).
  return progress > 0
    ? (interpolateColor(progress, [0, 1], [from, to], 'RGB', { gamma: 1 }) as string)
    : from;
}

export type StrandLayer = 'rest' | 'lit' | 'tail' | 'tip';

/** One layer of a strand: the resting fibre and its lit colour span the whole strand, the tail and tip its end. */
export function strandLayer(f: SplashFrame, i: number, layer: StrandLayer) {
  'worklet';
  const s = f.strands[i]!;
  const op =
    layer === 'rest'
      ? s.restOpacity
      : layer === 'lit'
        ? s.litOpacity
        : layer === 'tail'
          ? s.tailOpacity
          : s.tipOpacity;
  if (!s.visible || op <= 0) return { d: PATH_NONE, strokeOpacity: 0 };
  const from =
    layer === 'tail'
      ? Math.max(s.s, s.e - STRAND.tailLength)
      : layer === 'tip'
        ? Math.max(s.s, s.e - STRAND.tipLength)
        : s.s;
  return { d: trimmedPath(s.p, from, s.e), strokeOpacity: op * f.animatedOpacity };
}

interface StrandViewProps {
  frame: SharedValue<SplashFrame>;
  i: number;
  accent: boolean;
  colors: SplashColors;
  tipR: number;
}

/** One strand: the resting fibre, its lit colour while draining, the lit tail, and the light on its tip. */
function StrandView({ frame, i, accent, colors, tipR }: StrandViewProps) {
  // Each updater reads `frame` itself: Reanimated re-runs an updater only for the shared values it closes over,
  // and a value read inside a helper worklet doesn't count.
  const rest = useAnimatedProps(() => strandLayer(frame.value, i, 'rest'));
  const lit = useAnimatedProps(() => strandLayer(frame.value, i, 'lit'));
  const tail = useAnimatedProps(() => strandLayer(frame.value, i, 'tail'));
  const tip = useAnimatedProps(() => strandLayer(frame.value, i, 'tip'));
  const halo = useAnimatedProps(() => {
    const f = frame.value;
    const s = f.strands[i]!;
    const on = s.visible && s.showTip;
    return { cx: s.tipX, cy: s.tipY, opacity: on ? STRAND.tipHaloOpacity * s.appear * f.animatedOpacity : 0 };
  });
  const dot = useAnimatedProps(() => {
    const f = frame.value;
    const s = f.strands[i]!;
    const on = s.visible && s.showTip;
    return { cx: s.tipX, cy: s.tipY, opacity: on ? s.appear * f.animatedOpacity : 0 };
  });
  const litColor = accent ? colors.accent : colors.light;
  return (
    <>
      <AnimatedPath animatedProps={rest} fill="none" stroke={colors.white} strokeWidth={STRAND.stroke} />
      <AnimatedPath animatedProps={lit} fill="none" stroke={litColor} strokeWidth={STRAND.stroke} />
      <AnimatedPath animatedProps={tail} fill="none" stroke={litColor} strokeWidth={STRAND.stroke} />
      <AnimatedPath
        animatedProps={tip}
        fill="none"
        stroke={litColor}
        strokeWidth={STRAND.stroke}
        strokeLinecap="round"
      />
      <AnimatedCircle animatedProps={halo} r={STRAND.tipHaloR} fill={accent ? 'url(#so)' : 'url(#sc)'} />
      <AnimatedCircle animatedProps={dot} r={tipR} fill={accent ? colors.accent : colors.white} />
    </>
  );
}

interface CoreViewProps {
  frame: SharedValue<SplashFrame>;
  i: number;
  gx: number;
  gy: number;
  accent: boolean;
  colors: SplashColors;
}

/** The soft bloom where a light lands as a core. */
function BloomView({ frame, i, gx, gy, accent }: Omit<CoreViewProps, 'colors'>) {
  const props = useAnimatedProps(() => {
    const b = frame.value.symbol.bloom[i]!;
    const on = b >= 0 && b < 1;
    return { r: lerp(SYMBOL.bloomR[0], SYMBOL.bloomR[1], on ? b : 0), opacity: on ? 0.6 * (1 - b) : 0 };
  });
  return <AnimatedCircle animatedProps={props} cx={gx} cy={gy} fill={accent ? 'url(#lo)' : 'url(#lw)'} />;
}

function CoreView({ frame, i, gx, gy, accent, colors }: CoreViewProps) {
  const from = accent ? colors.accent : colors.white;
  const to = accent ? colors.logoAccent : colors.logoInk;
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const scale = f.symbol.cores[i]!;
    return { r: SYMBOL.coreR * scale, opacity: scale > 0 ? 1 : 0, fill: mix(f.recolour, from, to) };
  });
  return <AnimatedCircle animatedProps={props} cx={gx} cy={gy} />;
}

interface LockupViewProps {
  frame: SharedValue<SplashFrame>;
  G: SplashGeometry;
  colors: SplashColors;
}

/** The lockup as it builds: laid out at scale k, moved and scaled with transforms during the hand-off. */
function AnimatedLockup({ frame, G, colors }: LockupViewProps) {
  const { k, u } = G;
  const box = SYMBOL.grid + 2 * SYMBOL_PAD;
  const container = useAnimatedStyle(() => {
    const f = frame.value;
    const l = f.lockup;
    return {
      opacity: l.opacity * f.animatedOpacity,
      transform: [{ translateX: l.x - G.lockX }, { translateY: l.y - G.lockY }, { scale: l.scale / k }],
    };
  });
  const symbol = useAnimatedStyle(() => ({
    transform: [{ translateX: LOCKUP.symbolSlide * (1 - frame.value.lockup.slide) * k }],
  }));
  // The wordmark slides out from behind the symbol, clipped 6 units right of the symbol's edge.
  const clip = useAnimatedStyle(() => {
    const sx = LOCKUP.symbolSlide * (1 - frame.value.lockup.slide);
    return { transform: [{ translateX: (sx + LOCKUP.clipFromSymbol) * k }] };
  });
  // Its own landing (window points) is divided by the lockup's scale, which it sits inside.
  const wordmark = useAnimatedStyle(() => {
    const l = frame.value.lockup;
    const sx = LOCKUP.symbolSlide * (1 - l.slide);
    const wx = LOCKUP.wordmarkX - LOCKUP.wordmarkSlide * (1 - l.slide);
    const c = l.scale / k;
    const landing = l.wordmarkLanding;
    return {
      opacity: l.wordmarkOpacity,
      transform: [
        { translateX: (wx - sx - LOCKUP.clipFromSymbol) * k + landing.dx / c },
        { translateY: landing.dy / c },
        { scale: landing.scale },
      ],
    };
  });
  const lead = useAnimatedProps(() => ({ fill: mix(frame.value.recolour, colors.white, colors.logoInk) }));
  const tail = useAnimatedProps(() => ({ fill: mix(frame.value.recolour, colors.light, colors.logoCentre) }));
  const halo = useAnimatedProps(() => ({ opacity: frame.value.symbol.halo }));
  const ring = useAnimatedProps(() => {
    const f = frame.value;
    const share = f.symbol.ring;
    const on = share > 0.001;
    return {
      d: on ? ringArcPath(GRID_C, GRID_C, SYMBOL.ringR, SYMBOL.ringFrom, share) : PATH_NONE,
      strokeOpacity: on ? 1 : 0,
      stroke: mix(f.recolour, colors.white, colors.logoInk),
    };
  });
  const ringLight = useAnimatedProps(() => {
    const share = frame.value.symbol.ring;
    const a = ((SYMBOL.ringFrom + 360 * share) * Math.PI) / 180;
    const o = Math.min(1, 7 * share, 7 * (1 - share));
    return {
      cx: GRID_C + SYMBOL.ringR * Math.cos(a),
      cy: GRID_C + SYMBOL.ringR * Math.sin(a),
      opacity: share > 0.001 && share < 0.999 ? 0.55 * o : 0,
    };
  });
  const centre = useAnimatedProps(() => {
    const f = frame.value;
    return { opacity: f.symbol.center, fill: mix(f.recolour, colors.light, colors.logoCentre) };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.origin,
        { left: G.lockX, top: G.lockY, width: LOCKUP.width * k, height: LOCKUP.height * k },
        container,
      ]}
    >
      <Animated.View
        style={[
          styles.abs,
          styles.clip,
          { left: 0, top: -12 * k, width: 420 * k, height: (LOCKUP.height + 24) * k },
          clip,
        ]}
      >
        <Animated.View style={[styles.abs, styles.origin, { left: 0, top: 12 * k }, wordmark]}>
          <FittedSvg
            width={WORDMARK_BOX.width * k}
            height={WORDMARK_BOX.height * k}
            viewBox={`0 0 ${WORDMARK_BOX.width} ${WORDMARK_BOX.height}`}
          >
            <AnimatedPath d={WORDMARK_LEAD} animatedProps={lead} />
            <AnimatedPath d={WORDMARK_TAIL} animatedProps={tail} />
          </FittedSvg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.abs, { left: -SYMBOL_PAD * u, top: -SYMBOL_PAD * u }, symbol]}>
        <FittedSvg width={box * u} height={box * u} viewBox={`${-SYMBOL_PAD} ${-SYMBOL_PAD} ${box} ${box}`}>
          <Defs>
            <Glow id="lc" color={colors.light} />
            <Glow id="lw" color={colors.white} />
            <Glow id="lo" color={colors.accent} />
          </Defs>
          <AnimatedCircle animatedProps={halo} cx={GRID_C} cy={GRID_C} r={SYMBOL.haloR} fill="url(#lc)" />
          {G.cores.map((c, i) => (
            <BloomView key={c.a} frame={frame} i={i} gx={c.gx} gy={c.gy} accent={c.accent} />
          ))}
          <AnimatedPath
            animatedProps={ring}
            fill="none"
            strokeWidth={SYMBOL.ringStroke}
            strokeLinecap="round"
          />
          <AnimatedCircle animatedProps={ringLight} r={SYMBOL.ringLightR} fill="url(#lw)" />
          {G.cores.map((c, i) => (
            <CoreView key={c.a} frame={frame} i={i} gx={c.gx} gy={c.gy} accent={c.accent} colors={colors} />
          ))}
          <AnimatedCircle animatedProps={centre} cx={GRID_C} cy={GRID_C} r={SYMBOL.centreR} />
        </FittedSvg>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * The animated splash (motion-spec.json): draws the frame for the clock's time on the UI thread, hands off to
 * the first screen and reports when it is done. A tap anywhere skips to the hand-off.
 */
export function SplashOverlay({
  G,
  T,
  dest,
  colors,
  heroRadius,
  freezeAt,
  freezeInHandoff,
  onFirstFrame,
  onFinished,
}: SplashOverlayProps) {
  const { t } = useTranslation('common');
  const statusBarHeight = useSafeAreaInsets().top;
  const [passThrough, setPassThrough] = useState(false);
  const [statusLight, setStatusLight] = useState(true);
  const begun = useSharedValue(false);
  const reported = useSharedValue({ pass: false, status: false, done: false });
  const animated = T.variant === 'first' || T.variant === 'returning';
  const logoTextScale = liveWordmarkScale(Platform.OS, PixelRatio.get(), PixelRatio.getFontScale());

  useFrameCallback((info) => {
    const c = splashClock.value;
    if (!c.started) return;
    const dt = begun.value ? (info.timeSincePreviousFrame ?? 0) : 0;
    begun.value = true;
    splashClock.value = advanceClock(c, dt, { T, ready: splashReady.value, freezeAt, freezeInHandoff });
    splashTick.value += 1;
  });

  const frame = useDerivedValue(() => {
    const c = splashClock.value;
    return splashFrame(
      { G, T, dest, target: splashTarget.value, heroRadius, logoTextScale },
      { t: c.t, hold: c.hold, fallbackAt: c.fallbackAt },
    );
  });

  useAnimatedReaction(
    () => frame.value,
    (f) => {
      const c = splashClock.value;
      const r = reported.value;
      splashReveal.value = f.finished ? REVEAL_IDLE : f.reveal;
      splashHidesLogo.value = animated && dest === 'signIn' && c.fallbackAt < 0 && !f.finished ? 1 : 0;
      if (!r.pass && c.t >= f.exit0) {
        reported.value = { ...reported.value, pass: true };
        runOnJS(setPassThrough)(true);
      }
      // The status bar takes the destination's style once the navy no longer sits behind it: dissolved past
      // half, or contracted below the status bar onto the hero card.
      const navyBehindStatusBar = f.surface.opacity > 0.5 && f.surface.y < statusBarHeight;
      if (!r.status && c.t >= f.exit0 && !navyBehindStatusBar) {
        reported.value = { ...reported.value, status: true };
        runOnJS(setStatusLight)(false);
      }
      if (!r.done && f.finished) {
        reported.value = { ...reported.value, done: true };
        runOnJS(onFinished)();
      }
    },
  );

  const root = useAnimatedStyle(() => ({ opacity: frame.value.finished ? 0 : 1 }));
  const surface = useAnimatedStyle(() => {
    const s = frame.value.surface;
    return {
      left: s.x,
      top: s.y,
      width: s.w,
      height: s.h,
      borderRadius: s.r,
      opacity: s.opacity,
      backgroundColor: mix(s.mix, colors.navy, colors.card),
    };
  });
  const fullLockup = useAnimatedStyle(() => ({ opacity: frame.value.fullLockupOpacity }));
  const seed = useAnimatedProps(() => ({ opacity: frame.value.seedOpacity }));

  const skip = () => {
    runOnUI(() => {
      'worklet';
      splashClock.value = skipClock(splashClock.value, T);
    })();
  };

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, root]}
      pointerEvents={passThrough ? 'none' : 'auto'}
      onLayout={() => requestAnimationFrame(onFirstFrame)}
      testID="splash-overlay"
    >
      {statusLight ? <StatusBar style="light" /> : null}
      <Animated.View style={[styles.abs, surface]} />
      <Svg style={StyleSheet.absoluteFill} width={G.W} height={G.H} pointerEvents="none">
        <Defs>
          <Glow id="sc" color={colors.light} />
          <Glow id="so" color={colors.accent} />
        </Defs>
        {G.cores.map((c, i) => (
          <StrandView key={c.a} frame={frame} i={i} accent={c.accent} colors={colors} tipR={G.tipR} />
        ))}
        <AnimatedCircle
          animatedProps={seed}
          cx={G.cx}
          cy={G.cy}
          r={SYMBOL.centreR * G.u}
          fill={colors.light}
        />
      </Svg>
      <Animated.View pointerEvents="none" style={[styles.abs, { left: G.lockX, top: G.lockY }, fullLockup]}>
        <StaticLockup scale={G.k} colors={colors} />
      </Animated.View>
      <AnimatedLockup frame={frame} G={G} colors={colors} />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={skip}
        disabled={passThrough}
        accessibilityRole="button"
        accessibilityLabel="fiberglass-aa"
        accessibilityHint={t('splash.skipHint')}
        testID="splash-skip"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  origin: { transformOrigin: 'left top' },
  clip: { overflow: 'hidden' },
});
