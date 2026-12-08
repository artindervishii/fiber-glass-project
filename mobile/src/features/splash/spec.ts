// The splash screen's numbers, from the hand-over package (motion-spec.json, engine.js v1.0). Times are in ms
// from the first animated frame, lengths in points. Change nothing here without the user's OK.

/** Cubic Bézier control points of the named easings. */
export const CURVES = {
  /** General purpose in-out: fades, colour changes. */
  standard: [0.4, 0, 0.2, 1],
  /** Hand-off into the app: quick start, long settle. */
  emphasized: [0.2, 0, 0, 1],
  /** Symmetric moves: ring, lockup slide, strand drain. */
  inOut: [0.65, 0, 0.35, 1],
  /** Light travelling down a fibre: gathers speed, eases into the core. */
  travel: [0.45, 0, 0.15, 1],
  /** Decelerate only: strand tightening, items rising in. */
  out: [0.16, 1, 0.3, 1],
  /** Slight overshoot when a core lands. */
  back: [0.34, 1.56, 0.64, 1],
  linear: [0, 0, 1, 1],
} as const;

export type EaseName = keyof typeof CURVES;

/** Durations of the two animated versions. `from`: how much of each strand is already drawn at its start. */
export interface MotionParams {
  first: number;
  stagger: number;
  grow: number;
  from: number;
  drain: number;
  ring: number;
  lock: number;
  settle: number;
  exit: number;
}

export const FIRST_LAUNCH: MotionParams = {
  first: 40,
  stagger: 45,
  grow: 560,
  from: 0,
  drain: 320,
  ring: 300,
  lock: 390,
  settle: 180,
  exit: 460,
};

export const RETURNING_LAUNCH: MotionParams = {
  first: 0,
  stagger: 22,
  grow: 220,
  from: 0.6,
  drain: 200,
  ring: 220,
  lock: 300,
  settle: 80,
  exit: 380,
};

/** Reduced motion: the lockup fades in, holds, then the splash dissolves. Nothing moves. */
export const REDUCED = { fade: 220, settle: 680, exit: 250 } as const;

/** Halo of the centre light: in over the first 320 ms, out over 260 ms from the lockup slide. */
export const HALO = { inMs: 320, outMs: 260, max: 0.55 } as const;
/** A core lands: scale 50% → 100% with overshoot; its bloom fades out. */
export const CORE = { landMs: 240, bloomMs: 360, from: 0.5 } as const;
/** The jacket ring starts this long after the last core docks. */
export const RING_GAP = 40;
/** Waiting for the app: the light starts breathing after 500 ms; one breath (100% → 55% → 100%) takes 1500 ms. */
export const BREATH = { delayMs: 500, periodMs: 1500, depth: 0.45 } as const;
/** A tap fast-forwards to the hand-off at this rate (the prototype's skip). */
export const SKIP_RATE = 7;
/** Below this frame rate in the first 200 ms the rest plays as the reduced version. */
export const FPS_CHECK = { windowMs: 200, minFps: 40 } as const;
/** The longest step between two frames the clock takes, as in the prototype. */
export const MAX_FRAME_STEP_MS = 64;

/** The lockup at scale 1 is the sign-in header lockup: 44 pt symbol, 12 pt gap, 185 pt wordmark. */
export const LOCKUP = {
  width: 241,
  height: 44,
  symbol: 44,
  wordmarkX: 56,
  /** The symbol starts this far right of its place in the lockup (241 / 2 − 22). */
  symbolSlide: 98.5,
  /** The wordmark starts this far left of its place. */
  wordmarkSlide: 28,
  /** The wordmark is clipped this far right of the symbol's left edge (44 + 6). */
  clipFromSymbol: 50,
  /** The lockup grows to at most this scale on the splash. */
  maxScale: 1.18,
} as const;

/** The symbol on its 48 unit grid. */
export const SYMBOL = {
  grid: 48,
  ringR: 21,
  ringStroke: 2.6,
  centreR: 5,
  coreR: 4.2,
  coreOrbit: 12,
  haloR: 17,
  bloomR: [6, 15],
  ringLightR: 6.5,
  /** Degrees, clockwise from 3 o'clock, in docking order; 300 is the orange core. */
  dockOrder: [180, 0, 240, 60, 120, 300],
  accentAngle: 300,
  /** The ring draws clockwise from the orange core. */
  ringFrom: -60,
} as const;

/** Strands: the left ribbon at 390 × 844, relative to the screen centre. The right one is it turned 180°. */
export interface RibbonStrand {
  p0: readonly [number, number];
  p1: readonly [number, number];
  h: number;
  d0: readonly [number, number];
  d1: readonly [number, number];
  spread: number;
}

export const LEFT_RIBBON: Record<180 | 240 | 120, RibbonStrand> = {
  180: { p0: [-215, 300], p1: [-140, 200], h: 95, d0: [0, 0], d1: [0, 0], spread: 0 },
  240: { p0: [-215, 205], p1: [-150, 120], h: 112, d0: [0, -60], d1: [-22, -30], spread: -1 },
  120: { p0: [-215, 392], p1: [-128, 282], h: 80, d0: [0, 50], d1: [20, 30], spread: 1 },
};

export const STRAND = {
  /** The right ribbon's far y values are flattened so it stays below the status bar. */
  rightYFactor: 0.78,
  /** At the core the loose shape is this far out (× (1 − q)) and spread this much (× spread). */
  looseShift: 8,
  looseSpread: 13,
  looseHandleSpread: 10,
  stroke: 1.5,
  restOpacity: 0.17,
  litOpacity: 0.45,
  tailLength: 0.22,
  tailOpacity: 0.4,
  tipLength: 0.07,
  tipOpacity: 0.9,
  /** A strand fades in over this long; its rest colour fades over 45% of the drain. */
  appearMs: 90,
  drainFadeShare: 0.45,
  tipHaloR: 10,
  tipHaloOpacity: 0.6,
} as const;

/** Hand-off tracks: start and length as fractions of the hand-off duration. */
export const TRACKS = {
  signIn: {
    sheetContent: { start: 0.35, length: 0.65, rise: 12 },
    header: { start: 0.5, length: 0.5, rise: 6 },
  },
  home: {
    lockupFade: { length: 0.32 },
    greeting: { start: 0.1, length: 0.5 },
    items: { start: 0.18, step: 0.07, fadeLength: 0.45, riseLength: 0.6, rise: 16 },
    heroContent: { start: 0.5, length: 0.5 },
  },
} as const;

/** The sign-in screen's logo matches the lockup at scale 1. */
export const SIGN_IN_LOGO_SIZE = LOCKUP.symbol;
