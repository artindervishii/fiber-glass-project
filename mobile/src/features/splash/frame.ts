// One moment of the splash as numbers: a port of the prototype's frame(t) (engine.js) that the overlay draws.
// Pure worklet functions, so every state can be reproduced and tested.

import { lerp, progress } from './easing';
import { strandPoints, type SplashGeometry } from './geometry';
import { pointAtLength } from './curves';
import { BREATH, CORE, HALO, LOCKUP, REDUCED, STRAND, TRACKS } from './spec';
import { exitDuration, type SplashDestination, type SplashTimeline } from './timeline';
import { WORDMARK_FONT } from './wordmark';

/** Stands for "still waiting for the app" in `hold`. */
export const HOLD_OPEN = 1e9;

export interface TargetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StrandFrame {
  visible: boolean;
  /** Control points [x0, y0, … x3, y3]. */
  p: number[];
  /** Drawn from `s` to `e` (fractions of the length). */
  s: number;
  e: number;
  restOpacity: number;
  litOpacity: number;
  tailOpacity: number;
  tipOpacity: number;
  /** The light point on the tip (until the core docks). */
  showTip: boolean;
  tipX: number;
  tipY: number;
  appear: number;
}

export interface SymbolFrame {
  halo: number;
  ring: number;
  /** Scale of each core, 0 before it docks. */
  cores: number[];
  /** Bloom progress of each core, −1 before it docks. */
  bloom: number[];
  center: number;
}

export interface LockupFrame {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  /** 0: symbol alone at the lockup centre; 1: symbol left with the wordmark beside it. */
  slide: number;
  wordmarkOpacity: number;
  /**
   * The wordmark's own move (window points) and scale (about its top left) on top of the lockup's. No change except
   * while landing on the sign-in logo, whose wordmark is text at a fixed size rather than part of its measured height.
   */
  wordmarkLanding: { dx: number; dy: number; scale: number };
}

const NO_LANDING = { dx: 0, dy: 0, scale: 1 } as const;

/** Window position of the wordmark's top left and its scale (lockup units to points). */
export function wordmarkPlacement(l: LockupFrame): { x: number; y: number; scale: number } {
  'worklet';
  const wx = LOCKUP.wordmarkX - LOCKUP.wordmarkSlide * (1 - l.slide);
  return {
    x: l.x + wx * l.scale + l.wordmarkLanding.dx,
    y: l.y + l.wordmarkLanding.dy,
    scale: l.scale * l.wordmarkLanding.scale,
  };
}

export interface RevealFrame {
  sheetOpacity: number;
  sheetRise: number;
  headerOpacity: number;
  headerRise: number;
  greeting: number;
  items: { opacity: number; rise: number }[];
  heroContent: number;
}

export interface SplashFrame {
  exit0: number;
  exit1: number;
  /** Layout progress of the hand-off (emphasized). */
  handoff: number;
  /** Everything has handed over; the overlay can go. */
  finished: boolean;
  strands: StrandFrame[];
  /** Strands and the animated lockup fade with this when falling back to the reduced version. */
  animatedOpacity: number;
  symbol: SymbolFrame;
  lockup: LockupFrame;
  /** The finished lockup at its settled place (reduced, static and fallback). */
  fullLockupOpacity: number;
  /** The centre light alone at the window centre (reduced version). */
  seedOpacity: number;
  /** The navy layer behind everything. `mix` blends it towards the hero card's surface colour. */
  surface: { x: number; y: number; w: number; h: number; r: number; opacity: number; mix: number };
  /** Sign-in: the lockup's colours move towards the sign-in logo's colours. */
  recolour: number;
  reveal: RevealFrame;
}

export interface FrameInput {
  t: number;
  /** Extra wait after `settle1` until the app was ready (HOLD_OPEN while waiting). */
  hold: number;
  /** Time the clock switched to the reduced version, or −1. */
  fallbackAt: number;
}

export interface FrameContext {
  G: SplashGeometry;
  T: SplashTimeline;
  dest: SplashDestination;
  /** Window rectangle of the hand-off target (the sign-in logo or the hero card). */
  target: TargetRect;
  /** Corner radius of the hero card. */
  heroRadius: number;
  /** Size of the sign-in logo's live wordmark against the outlines (liveWordmarkScale); 1 if left out. */
  logoTextScale?: number;
}

function strandFrame(ctx: FrameContext, i: number, t: number): StrandFrame {
  'worklet';
  const { G, T } = ctx;
  const V = T.params;
  const g0 = T.grow0[i]!;
  const dk = T.dock[i]!;
  const hidden: StrandFrame = {
    visible: false,
    p: [0, 0, 0, 0, 0, 0, 0, 0],
    s: 0,
    e: 0,
    restOpacity: 0,
    litOpacity: 0,
    tailOpacity: 0,
    tipOpacity: 0,
    showTip: false,
    tipX: 0,
    tipY: 0,
    appear: 0,
  };
  if (t < g0 || t > dk + V.drain) return hidden;
  const e = lerp(V.from, 1, progress(t, g0, V.grow, 'travel'));
  const s = lerp(V.from, 1, progress(t, dk, V.drain, 'inOut'));
  if (e - s < 0.001) return hidden;
  const p = strandPoints(G, i, progress(t, g0, V.grow, 'out'));
  const ap = progress(t, g0, STRAND.appearMs, 'standard');
  const dr = progress(t, dk, V.drain * STRAND.drainFadeShare, 'standard');
  const showTip = t < dk;
  const tip = showTip ? pointAtLength(p, e) : [0, 0];
  return {
    visible: true,
    p,
    s,
    e,
    restOpacity: STRAND.restOpacity * ap * (1 - dr),
    litOpacity: STRAND.litOpacity * dr,
    tailOpacity: STRAND.tailOpacity * ap,
    tipOpacity: STRAND.tipOpacity * ap,
    showTip,
    tipX: tip[0]!,
    tipY: tip[1]!,
    appear: ap,
  };
}

function symbolFrame(ctx: FrameContext, t: number, hold: number): SymbolFrame {
  'worklet';
  const { T } = ctx;
  const cores: number[] = [];
  const bloom: number[] = [];
  for (let i = 0; i < 6; i++) {
    const dk = T.dock[i]!;
    cores.push(t < dk ? 0 : lerp(CORE.from, 1, progress(t, dk, CORE.landMs, 'back')));
    bloom.push(t < dk ? -1 : progress(t, dk, CORE.bloomMs, 'out'));
  }
  let center = 1;
  const exit0 = T.settle1 + hold;
  if (hold > 0 && t > T.settle1 + BREATH.delayMs && t < exit0) {
    const phase = (t - T.settle1 - BREATH.delayMs) / BREATH.periodMs;
    center = 1 - BREATH.depth * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase));
  }
  return {
    halo:
      HALO.max * progress(t, 0, HALO.inMs, 'standard') * (1 - progress(t, T.lock0, HALO.outMs, 'standard')),
    ring: progress(t, T.ring0, T.params.ring, 'inOut'),
    cores,
    bloom,
    center,
  };
}

function revealFrame(t: number, exit0: number, D: number, active: boolean): RevealFrame {
  'worklet';
  const q = (a: number, b: number, name: 'standard' | 'out' = 'standard') => {
    'worklet';
    return active ? progress(t, exit0 + a * D, b * D, name) : 1;
  };
  const S = TRACKS.signIn;
  const H = TRACKS.home;
  const items: { opacity: number; rise: number }[] = [];
  for (let n = 0; n < 4; n++) {
    const start = H.items.start + H.items.step * n;
    items.push({
      opacity: q(start, H.items.fadeLength),
      rise: H.items.rise * (1 - q(start, H.items.riseLength, 'out')),
    });
  }
  return {
    sheetOpacity: q(S.sheetContent.start, S.sheetContent.length),
    sheetRise: S.sheetContent.rise * (1 - q(S.sheetContent.start, S.sheetContent.length, 'out')),
    headerOpacity: q(S.header.start, S.header.length),
    headerRise: S.header.rise * (1 - q(S.header.start, S.header.length, 'out')),
    greeting: q(H.greeting.start, H.greeting.length),
    items,
    heroContent: q(H.heroContent.start, H.heroContent.length),
  };
}

/** The splash at time `t`. */
export function splashFrame(ctx: FrameContext, input: FrameInput): SplashFrame {
  'worklet';
  const { G, T, target } = ctx;
  // Without a measured target there is nothing to land on: dissolve instead.
  const dest = target.w > 0 && target.h > 0 ? ctx.dest : 'none';
  const { t, hold, fallbackAt } = input;
  const V = T.params;
  const animated = T.variant === 'first' || T.variant === 'returning';
  const fallingBack = animated && fallbackAt >= 0;
  const settle1 = fallingBack ? fallbackAt + REDUCED.fade + REDUCED.settle : T.settle1;
  const exit0 = settle1 + hold;
  const D = exitDuration(T, dest, fallingBack);
  const exit1 = exit0 + D;
  const full = { x: 0, y: 0, w: G.W, h: G.H, r: 0, opacity: 1, mix: 0 };

  // The reduced, static and fallback versions all dissolve over the finished screen.
  if (!animated || fallingBack) {
    const pd = progress(t, exit0, REDUCED.exit, 'standard');
    const ta = fallingBack ? Math.min(t, fallbackAt) : 0;
    const pf = fallingBack
      ? progress(t, fallbackAt, REDUCED.fade, 'standard')
      : T.variant === 'reduced'
        ? progress(t, 0, REDUCED.fade, 'standard')
        : 1;
    const strands: StrandFrame[] = [];
    for (let i = 0; i < 6; i++) strands.push(strandFrame(ctx, i, fallingBack ? ta : -1));
    return {
      exit0,
      exit1,
      handoff: 0,
      finished: t >= exit1,
      strands,
      animatedOpacity: fallingBack ? 1 - pf : 0,
      symbol: symbolFrame(ctx, fallingBack ? ta : 0, 0),
      lockup: {
        x: G.lockX,
        y: G.lockY,
        scale: G.k,
        opacity: fallingBack ? 1 - pf : 0,
        slide: fallingBack ? progress(ta, T.lock0, V.lock, 'inOut') : 1,
        wordmarkOpacity: fallingBack ? progress(ta, T.lock0 + 0.2 * V.lock, 0.55 * V.lock, 'standard') : 1,
        wordmarkLanding: NO_LANDING,
      },
      fullLockupOpacity: pf * (1 - pd),
      seedOpacity: T.variant === 'reduced' ? 1 - pf : 0,
      surface: { ...full, opacity: 1 - pd },
      recolour: 0,
      reveal: revealFrame(t, exit0, D, false),
    };
  }

  const pe = progress(t, exit0, D, 'emphasized');
  const strands: StrandFrame[] = [];
  for (let i = 0; i < 6; i++) strands.push(strandFrame(ctx, i, t));
  const symbol = symbolFrame(ctx, t, hold);
  const slide = progress(t, T.lock0, V.lock, 'inOut');
  const wordmarkOpacity = progress(t, T.lock0 + 0.2 * V.lock, 0.55 * V.lock, 'standard');
  const lockup: LockupFrame = {
    x: G.lockX,
    y: G.lockY,
    scale: G.k,
    opacity: 1,
    slide,
    wordmarkOpacity,
    wordmarkLanding: NO_LANDING,
  };
  let surface = full;
  let recolour = 0;

  if (dest === 'signIn') {
    // The lockup lands on the sign-in logo while the navy dissolves into the screen behind it.
    const targetScale = target.h > 0 ? target.h / LOCKUP.height : 1;
    lockup.x = lerp(G.lockX, target.x, pe);
    lockup.y = lerp(G.lockY, target.y, pe);
    lockup.scale = lerp(G.k, targetScale, pe);
    // The logo's wordmark is text beside its symbol at the text's own size (the outlines' at scale 1, as
    // SIGN_IN_LOGO_SIZE sets the logo, unless the system shrinks it), not at the scale of the logo's height, which is
    // rounded to pixels. React Native, like CSS, centres the font's ascent and descent in the text's line, which is
    // centred in the logo: its baseline sits half their difference below the logo's middle.
    const s = ctx.logoTextScale ?? 1;
    const F = WORDMARK_FONT;
    const baselineBelowMiddle = (s * F.size * (F.ascent - F.descent)) / F.unitsPerEm / 2;
    lockup.wordmarkLanding = {
      dx: LOCKUP.wordmarkX * (1 - targetScale) * pe,
      dy: (target.h / 2 + baselineBelowMiddle - s * F.baseline) * pe,
      scale: lerp(G.k, s, pe) / lockup.scale,
    };
    surface = { ...full, opacity: 1 - pe };
    recolour = pe;
  } else if (dest === 'home') {
    // The navy contracts into the hero card and turns into its surface; the card's content then shows through.
    lockup.opacity = 1 - progress(t, exit0, TRACKS.home.lockupFade.length * D, 'standard');
    surface = {
      x: lerp(0, target.x, pe),
      y: lerp(0, target.y, pe),
      w: lerp(G.W, target.w, pe),
      h: lerp(G.H, target.h, pe),
      r: lerp(0, ctx.heroRadius, pe),
      mix: pe,
      opacity:
        1 -
        progress(
          t,
          exit0 + TRACKS.home.heroContent.start * D,
          TRACKS.home.heroContent.length * D,
          'standard',
        ),
    };
  } else {
    const pd = progress(t, exit0, D, 'standard');
    lockup.opacity = 1 - pd;
    surface = { ...full, opacity: 1 - pd };
  }

  return {
    exit0,
    exit1,
    handoff: pe,
    finished: t >= exit1,
    strands,
    animatedOpacity: 1,
    symbol,
    lockup,
    fullLockupOpacity: 0,
    seedOpacity: 0,
    surface,
    recolour,
    reveal: revealFrame(t, exit0, D, dest !== 'none'),
  };
}
