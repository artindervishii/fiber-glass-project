import { CURVES, type EaseName } from './spec';

export function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

/** Cubic Bézier easing solved by bisection, exactly as the prototype does it (40 steps, 1e-6). */
export function bezierAt(x1: number, y1: number, x2: number, y2: number, x: number): number {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 40; i++) {
    const e = ((ax * u + bx) * u + cx) * u - x;
    if (Math.abs(e) < 1e-6) break;
    if (e < 0) lo = u;
    else hi = u;
    u = (lo + hi) / 2;
  }
  return ((ay * u + by) * u + cy) * u;
}

export function ease(name: EaseName, x: number): number {
  'worklet';
  const v = clamp01(x);
  if (name === 'linear') return v;
  const c = CURVES[name];
  return bezierAt(c[0], c[1], c[2], c[3], v);
}

/** Eased progress of a track that starts at `t0` and lasts `dur` (the prototype's P). */
export function progress(t: number, t0: number, dur: number, name: EaseName = 'linear'): number {
  'worklet';
  const x = dur > 0 ? (t - t0) / dur : t >= t0 ? 1 : 0;
  return ease(name, x);
}
