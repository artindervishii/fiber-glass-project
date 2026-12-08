// Curve helpers for drawing a trimmed strand: react-native-svg has no `pathLength`, so a trim from `a` to `b`
// (fractions of the arc length, as the prototype's dashes) is drawn as the matching piece of the curve.

import { clamp01, lerp } from './easing';

/** Samples per curve for the arc-length table, as in the prototype. */
const SAMPLES = 40;

function cubicAt(p: number[], v: number, axis: 0 | 1): number {
  'worklet';
  const m = 1 - v;
  return (
    m * m * m * p[axis]! +
    3 * m * m * v * p[2 + axis]! +
    3 * m * v * v * p[4 + axis]! +
    v * v * v * p[6 + axis]!
  );
}

/** Bézier parameter at a fraction of the arc length. */
export function paramAtLength(p: number[], f: number): number {
  'worklet';
  const lengths = [0];
  let px = p[0]!;
  let py = p[1]!;
  for (let i = 1; i <= SAMPLES; i++) {
    const x = cubicAt(p, i / SAMPLES, 0);
    const y = cubicAt(p, i / SAMPLES, 1);
    lengths.push(lengths[i - 1]! + Math.hypot(x - px, y - py));
    px = x;
    py = y;
  }
  const target = clamp01(f) * lengths[SAMPLES]!;
  let i = 1;
  while (i < SAMPLES && lengths[i]! < target) i++;
  const span = lengths[i]! - lengths[i - 1]! || 1;
  return (i - 1 + (target - lengths[i - 1]!) / span) / SAMPLES;
}

/** Point at a fraction of the arc length (the prototype's pointAt). */
export function pointAtLength(p: number[], f: number): [number, number] {
  'worklet';
  const lengths = [0];
  const xs = [p[0]!];
  const ys = [p[1]!];
  for (let i = 1; i <= SAMPLES; i++) {
    const x = cubicAt(p, i / SAMPLES, 0);
    const y = cubicAt(p, i / SAMPLES, 1);
    lengths.push(lengths[i - 1]! + Math.hypot(x - xs[i - 1]!, y - ys[i - 1]!));
    xs.push(x);
    ys.push(y);
  }
  const target = clamp01(f) * lengths[SAMPLES]!;
  let i = 1;
  while (i < SAMPLES && lengths[i]! < target) i++;
  const w = (target - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1);
  return [lerp(xs[i - 1]!, xs[i]!, w), lerp(ys[i - 1]!, ys[i]!, w)];
}

/** The part of a cubic between parameters `u0` and `u1` (de Casteljau), flattened like the input. */
export function subCubic(p: number[], u0: number, u1: number): number[] {
  'worklet';
  // Split at u1 and keep the first part, then split that at u0 / u1 and keep the second part.
  const split = (q: number[], v: number, keepFirst: boolean): number[] => {
    'worklet';
    const out: number[] = [];
    for (let axis = 0; axis < 2; axis++) {
      const a = q[axis]!;
      const b = q[2 + axis]!;
      const c = q[4 + axis]!;
      const d = q[6 + axis]!;
      const ab = lerp(a, b, v);
      const bc = lerp(b, c, v);
      const cd = lerp(c, d, v);
      const abc = lerp(ab, bc, v);
      const bcd = lerp(bc, cd, v);
      const mid = lerp(abc, bcd, v);
      const pts = keepFirst ? [a, ab, abc, mid] : [mid, bcd, cd, d];
      for (let k = 0; k < 4; k++) out[k * 2 + axis] = pts[k]!;
    }
    return out;
  };
  const head = u1 >= 1 ? p : split(p, u1, true);
  if (u0 <= 0) return head;
  return split(head, u1 > 0 ? u0 / u1 : 0, false);
}

function r2(v: number): number {
  'worklet';
  return Math.round(v * 100) / 100;
}

export function cubicPath(p: number[]): string {
  'worklet';
  return `M${r2(p[0]!)} ${r2(p[1]!)}C${r2(p[2]!)} ${r2(p[3]!)} ${r2(p[4]!)} ${r2(p[5]!)} ${r2(p[6]!)} ${r2(p[7]!)}`;
}

/** Path of the strand drawn from `a` to `b` along its length; empty when nothing shows. */
export function trimmedPath(p: number[], a: number, b: number): string {
  'worklet';
  if (b - a <= 0) return '';
  return cubicPath(subCubic(p, paramAtLength(p, a), paramAtLength(p, b)));
}

/**
 * The jacket ring drawn clockwise from `fromDeg` over `share` of a full turn, on the 48 unit grid. Two arcs,
 * so a share above one half draws correctly.
 */
export function ringArcPath(cx: number, cy: number, r: number, fromDeg: number, share: number): string {
  'worklet';
  const s = clamp01(share);
  if (s <= 0) return '';
  const a0 = (fromDeg * Math.PI) / 180;
  const sweep = Math.min(s, 0.9999) * 2 * Math.PI;
  const am = a0 + sweep / 2;
  const a1 = a0 + sweep;
  const pt = (a: number) => {
    'worklet';
    return `${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`;
  };
  return `M${pt(a0)}A${r} ${r} 0 0 1 ${pt(am)}A${r} ${r} 0 0 1 ${pt(a1)}`;
}
