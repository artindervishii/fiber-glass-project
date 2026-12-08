import { LEFT_RIBBON, LOCKUP, STRAND, SYMBOL } from './spec';

export interface CorePoint {
  /** Angle in degrees, clockwise from 3 o'clock. */
  a: number;
  /** Position on screen. */
  x: number;
  y: number;
  /** Position on the 48 unit symbol grid. */
  gx: number;
  gy: number;
  accent: boolean;
}

/** Everything that depends only on the window size (motion-spec.json, geometry). */
export interface SplashGeometry {
  W: number;
  H: number;
  /** Lockup scale on the splash: min(1.18, (W − 48) / 241). */
  k: number;
  /** One symbol grid unit in points. */
  u: number;
  /** Centre of the full window (not the safe area). */
  cx: number;
  cy: number;
  fx: number;
  fy: number;
  cores: CorePoint[];
  /** Settled lockup origin. */
  lockX: number;
  lockY: number;
  /** Radius of the light point on a strand's tip. */
  tipR: number;
}

export function splashGeometry(W: number, H: number): SplashGeometry {
  const k = Math.min(LOCKUP.maxScale, (W - 48) / LOCKUP.width);
  const cx = W / 2;
  const cy = H / 2;
  const u = (LOCKUP.symbol * k) / SYMBOL.grid;
  const cores = SYMBOL.dockOrder.map((a) => {
    const r = (a * Math.PI) / 180;
    return {
      a,
      x: cx + SYMBOL.coreOrbit * u * Math.cos(r),
      y: cy + SYMBOL.coreOrbit * u * Math.sin(r),
      gx: SYMBOL.grid / 2 + SYMBOL.coreOrbit * Math.cos(r),
      gy: SYMBOL.grid / 2 + SYMBOL.coreOrbit * Math.sin(r),
      accent: a === SYMBOL.accentAngle,
    };
  });
  return {
    W,
    H,
    k,
    u,
    cx,
    cy,
    fx: W / 390,
    fy: H / 844,
    cores,
    lockX: cx - (LOCKUP.width / 2) * k,
    lockY: cy - (LOCKUP.symbol / 2) * k,
    tipR: (2.1 * k) / LOCKUP.maxScale + 0.2,
  };
}

/**
 * Control points of strand `i` (docking order), `q` from 0 (loose) to 1 (final), flattened as
 * [x0, y0, x1, y1, x2, y2, x3, y3]. Each strand arrives level at its core.
 */
export function strandPoints(G: SplashGeometry, i: number, q: number): number[] {
  'worklet';
  const c = G.cores[i]!;
  const right = c.a === 0 || c.a === 60 || c.a === 300;
  const key = (right ? (c.a + 180) % 360 : c.a) as 180 | 240 | 120;
  const b = LEFT_RIBBON[key];
  const s = right ? -1 : 1;
  const m = 1 - q;
  const ry = right ? STRAND.rightYFactor : 1;
  const x3 = c.x - s * STRAND.looseShift * m;
  const y3 = c.y + s * b.spread * STRAND.looseSpread * m;
  return [
    G.cx + s * (b.p0[0] + b.d0[0] * m) * G.fx,
    G.cy + s * (b.p0[1] + b.d0[1] * m) * G.fy * ry,
    G.cx + s * (b.p1[0] + b.d1[0] * m) * G.fx,
    G.cy + s * (b.p1[1] + b.d1[1] * m) * G.fy * ry,
    x3 - s * b.h * G.fx,
    y3 + s * b.spread * STRAND.looseHandleSpread * m,
    x3,
    y3,
  ];
}
