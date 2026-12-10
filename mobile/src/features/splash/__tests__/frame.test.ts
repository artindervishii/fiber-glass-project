// The app's frame port against the design hand-over's reference engine: geometry, strands, symbol, lockup and
// hand-off values at the key frames and along every millisecond range of both animated versions, on several
// screen sizes. The engine renders SVG markup, so its numbers are read back from the markup (rounded there to
// 2 or 4 decimals, hence the tolerances).

import engine from './fixtures/engine.reference';
import { splashGeometry, strandPoints, type SplashGeometry } from '../geometry';
import { HOLD_OPEN, splashFrame, wordmarkPlacement, type SplashFrame, type TargetRect } from '../frame';
import { REDUCED, STRAND } from '../spec';
import { splashTimeline, type SplashDestination, type SplashVariant } from '../timeline';
import { liveWordmarkScale, WORDMARK_LEAD, WORDMARK_TAIL } from '../wordmark';

const R2 = 0.0051;
const R4 = 0.000051;
const EXACT = 1e-9;

const SIZES: [number, number][] = [
  [390, 844],
  [360, 800],
  [412, 915],
  [320, 568],
  [768, 1024],
];
const KEY_FRAMES = [0, 250, 470, 775, 1030, 1368, 1635];

type Attrs = Record<string, string>;
interface Element {
  tag: string;
  a: Attrs;
}

function elements(markup: string): Element[] {
  const out: Element[] = [];
  for (const m of markup.matchAll(/<(path|circle)\b([^>]*?)\/>/g)) {
    const a: Attrs = {};
    for (const [, k, v] of m[2]!.matchAll(/([\w-]+)="([^"]*)"/g)) a[k!] = v!;
    out.push({ tag: m[1]!, a });
  }
  return out;
}

function num(a: Attrs, key: string, fallback?: number): number {
  const v = a[key];
  if (v === undefined) {
    if (fallback === undefined) throw new Error(`missing ${key}`);
    return fallback;
  }
  return Number(v);
}

function near(actual: number, expected: number, tolerance: number, what: string): void {
  if (!(Math.abs(actual - expected) <= tolerance)) {
    throw new Error(`${what}: app ${actual}, engine ${expected} (±${tolerance})`);
  }
}

function pathNumbers(d: string): number[] {
  return (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
}

/** The strands as the engine draws them, from the app's frame. */
function expectedStrands(f: SplashFrame, G: SplashGeometry) {
  const list: { tag: string; values: Record<string, number>; d?: number[] }[] = [];
  for (const s of f.strands) {
    if (!s.visible) continue;
    const dash = (a: number, b: number) => ({ dash: Math.max(0, b - a), offset: -a });
    list.push({ tag: 'path', d: s.p, values: { opacity: s.restOpacity, ...dash(s.s, s.e) } });
    if (s.litOpacity > 0)
      list.push({ tag: 'path', d: s.p, values: { opacity: s.litOpacity, ...dash(s.s, s.e) } });
    list.push({
      tag: 'path',
      d: s.p,
      values: { opacity: s.tailOpacity, ...dash(Math.max(s.s, s.e - STRAND.tailLength), s.e) },
    });
    list.push({
      tag: 'path',
      d: s.p,
      values: { opacity: s.tipOpacity, ...dash(Math.max(s.s, s.e - STRAND.tipLength), s.e) },
    });
    if (s.showTip) {
      list.push({
        tag: 'circle',
        values: { cx: s.tipX, cy: s.tipY, r: STRAND.tipHaloR, opacity: STRAND.tipHaloOpacity * s.appear },
      });
      list.push({ tag: 'circle', values: { cx: s.tipX, cy: s.tipY, r: G.tipR, opacity: s.appear } });
    }
  }
  return list;
}

function compareStrands(f: SplashFrame, G: SplashGeometry, back: string, at: string): void {
  const got = elements(back);
  const want = expectedStrands(f, G);
  expect({ at, count: got.length }).toEqual({ at, count: want.length });
  want.forEach((w, n) => {
    const g = got[n]!;
    const what = `${at} strand element ${n}`;
    expect(`${what} ${g.tag}`).toBe(`${what} ${w.tag}`);
    if (w.tag === 'path') {
      const d = pathNumbers(g.a.d!);
      w.d!.forEach((v, j) => near(v, d[j]!, R2, `${what} d[${j}]`));
      near(w.values.opacity!, num(g.a, 'stroke-opacity'), R2, `${what} opacity`);
      near(w.values.dash!, Number(g.a['stroke-dasharray']!.split(' ')[0]), R4, `${what} dash`);
      near(w.values.offset!, num(g.a, 'stroke-dashoffset'), R4, `${what} offset`);
    } else {
      for (const key of ['cx', 'cy', 'r', 'opacity'] as const) {
        near(w.values[key]!, num(g.a, key), R2, `${what} ${key}`);
      }
    }
  });
}

interface LockupMarkup {
  tx: number;
  ty: number;
  sc: number;
  op: number;
  clipX?: number;
  wordmarkX?: number;
  wordmarkOp?: number;
  sx: number;
  symbol: Element[];
}

/** The first lockup group in the engine's front markup, or the one with this name (its clip id suffix). */
function readLockup(front: string, name?: string): LockupMarkup | null {
  const head = /<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)"(?: opacity="([-\d.]+)")?>/;
  const group = name ? new RegExp(head.source + `<clipPath id="fg-wm${name}"`).exec(front) : head.exec(front);
  if (!group) return null;
  const rest = front.slice(group.index);
  const clip = /<rect x="([-\d.]+)" y="-12"/.exec(rest);
  const wm = /clip-path="url\(#[^)]+\)"(?: opacity="([-\d.]+)")?>/.exec(rest);
  const text = /<text x="([-\d.]+)"/.exec(rest);
  const sym = /<g transform="translate\(([-\d.]+) 0\) scale\(0\.9167\)">/.exec(rest)!;
  const symbolMarkup = rest.slice(sym.index, rest.indexOf('</g></g>', sym.index));
  return {
    tx: Number(group[1]),
    ty: Number(group[2]),
    sc: Number(group[3]),
    op: group[4] === undefined ? 1 : Number(group[4]),
    clipX: clip ? Number(clip[1]) : undefined,
    wordmarkOp: wm ? (wm[1] === undefined ? 1 : Number(wm[1])) : undefined,
    wordmarkX: text ? Number(text[1]) : undefined,
    sx: Number(sym[1]),
    symbol: elements(symbolMarkup),
  };
}

function compareSymbol(f: SplashFrame, G: SplashGeometry, symbol: Element[], at: string): void {
  const st = f.symbol;
  const halo = symbol.filter((e) => e.a.r === '17');
  expect({ at, halo: halo.length }).toEqual({ at, halo: st.halo > 0.005 ? 1 : 0 });
  if (halo[0]) near(st.halo, num(halo[0].a, 'opacity'), R2, `${at} halo`);

  const glows = symbol.filter((e) => e.a.fill?.startsWith('url(') && e.a.r !== '17');
  const dist = (e: Element) => Math.hypot(num(e.a, 'cx') - 24, num(e.a, 'cy') - 24);
  const blooms = glows.filter((e) => Math.abs(dist(e) - 12) < 0.5);
  const ringLights = glows.filter((e) => Math.abs(dist(e) - 21) < 0.5);
  const wantBlooms = st.bloom.flatMap((b, i) => (b >= 0 && b < 1 ? [{ b, c: G.cores[i]! }] : []));
  expect({ at, blooms: blooms.length }).toEqual({ at, blooms: wantBlooms.length });
  wantBlooms.forEach(({ b, c }, n) => {
    near(c.gx, num(blooms[n]!.a, 'cx'), R2, `${at} bloom ${n} cx`);
    near(6 + 9 * b, num(blooms[n]!.a, 'r'), R2, `${at} bloom ${n} r`);
    near(0.6 * (1 - b), num(blooms[n]!.a, 'opacity'), R2, `${at} bloom ${n} opacity`);
  });

  const ring = symbol.filter((e) => e.a.r === '21');
  expect({ at, ring: ring.length }).toEqual({ at, ring: st.ring > 0.001 ? 1 : 0 });
  if (ring[0]) {
    const dash = ring[0].a['stroke-dasharray'];
    if (st.ring < 0.999) near(st.ring, Number(dash!.split(' ')[0]), R4, `${at} ring`);
    else expect(dash).toBeUndefined();
    expect({ at, ringLight: ringLights.length }).toEqual({ at, ringLight: st.ring < 0.999 ? 1 : 0 });
    if (ringLights[0]) {
      const o = Math.min(1, 7 * st.ring, 7 * (1 - st.ring));
      near(0.55 * o, num(ringLights[0].a, 'opacity'), R2, `${at} ring light`);
    }
  }

  const cores = symbol.filter((e) => (e.a.fill === '#FFFFFF' || e.a.fill === '#FF8A00') && e.a.cx !== '24');
  const wantCores = st.cores.flatMap((s, i) => (s > 0 ? [{ s, c: G.cores[i]! }] : []));
  expect({ at, cores: cores.length }).toEqual({ at, cores: wantCores.length });
  wantCores.forEach(({ s, c }, n) => {
    near(c.gx, num(cores[n]!.a, 'cx'), R2, `${at} core ${n} cx`);
    near(c.gy, num(cores[n]!.a, 'cy'), R2, `${at} core ${n} cy`);
    near(4.2 * s, num(cores[n]!.a, 'r'), R2, `${at} core ${n} r`);
    expect(cores[n]!.a.fill).toBe(c.accent ? '#FF8A00' : '#FFFFFF');
  });

  const centre = symbol.find((e) => e.a.cx === '24' && e.a.cy === '24' && e.a.r === '5');
  near(st.center, num(centre!.a, 'opacity', 1), R2, `${at} centre`);
}

function compareLockup(
  f: SplashFrame,
  G: SplashGeometry,
  got: LockupMarkup | null,
  at: string,
  wantOpacity = f.lockup.opacity * f.animatedOpacity,
): void {
  expect({ at, lockup: got !== null }).toEqual({ at, lockup: wantOpacity > 0 });
  if (!got) return;
  const l = f.lockup;
  near(l.x, got.tx, R2, `${at} lockup x`);
  near(l.y, got.ty, R2, `${at} lockup y`);
  near(l.scale, got.sc, R4, `${at} lockup scale`);
  near(wantOpacity, got.op, R2, `${at} lockup opacity`);
  const sx = 98.5 * (1 - l.slide);
  near(sx, got.sx, R2, `${at} symbol slide`);
  expect({ at, wordmark: got.wordmarkOp !== undefined }).toEqual({ at, wordmark: l.wordmarkOpacity > 0.004 });
  if (got.wordmarkOp !== undefined) {
    near(l.wordmarkOpacity, got.wordmarkOp, R2, `${at} wordmark opacity`);
    near(sx + 50, got.clipX!, R2, `${at} wordmark clip`);
    near(56 - 28 * (1 - l.slide), got.wordmarkX!, R2, `${at} wordmark x`);
  }
  compareSymbol(f, G, got.symbol, at);
}

function sweep(T: { exit1: number }, step: number): number[] {
  const times = new Set(KEY_FRAMES);
  for (let t = 0; t <= T.exit1 + 60; t += step) times.add(t);
  return [...times].sort((a, b) => a - b);
}

describe('splash geometry', () => {
  it.each(SIZES)('matches the engine at %ix%i', (W, H) => {
    const G = splashGeometry(W, H);
    const E = engine.geometry(W, H);
    expect(G.k).toBeCloseTo(E.k, 12);
    expect(G.u).toBeCloseTo(E.u, 12);
    expect(G.lockX).toBeCloseTo(E.lock.x, 12);
    expect(G.lockY).toBeCloseTo(E.lock.y, 12);
    G.cores.forEach((c, i) => {
      const e = E.cores[i]!;
      expect([c.a, c.x, c.y, c.gx, c.gy]).toEqual([e.a, e.x, e.y, e.gx, e.gy]);
    });
    for (let i = 0; i < 6; i++) {
      for (const q of [0, 0.37, 1]) {
        expect(strandPoints(G, i, q)).toEqual(E.strand(i, q).flat());
      }
    }
  });

  it('centres the light on the full window with the launch frame dot size from 333 pt wide', () => {
    const G = splashGeometry(390, 844);
    expect([G.cx, G.cy]).toEqual([195, 422]);
    expect(5 * G.u).toBeCloseTo((5 * 44 * 1.18) / 48, 10);
    expect(5 * splashGeometry(333, 700).u).toBeCloseTo(5 * G.u, 10);
  });

  it('colours the wordmark like the engine: "fiberglass" white, "-aa" light, hyphen included', () => {
    const markup = engine.frame(1635, engine.timeline('first'), engine.geometry(390, 844)).front;
    expect(markup).toContain('fiberglass<tspan fill="#00C2E8">-aa</tspan>');
    const xs = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number).filter((_, i) => i % 2 === 0);
    // The hyphen's outline spans x 142.1 to 151.1; "fiberglass" ends at 139.9 and "aa" starts at 153.3.
    expect(Math.max(...xs(WORDMARK_LEAD))).toBeLessThan(141);
    expect(Math.min(...xs(WORDMARK_TAIL))).toBeCloseTo(142.1, 1);
  });
});

describe('splash timeline', () => {
  it('has the drawn times: logo complete and hand-off', () => {
    const first = splashTimeline('first');
    const returning = splashTimeline('returning');
    expect([first.lock1, first.settle1, first.settle1 + first.params.exit]).toEqual([1555, 1735, 2195]);
    expect([returning.lock1, returning.settle1, returning.settle1 + returning.params.exit]).toEqual([
      890, 970, 1350,
    ]);
    for (const variant of ['first', 'returning'] as const) {
      const T = splashTimeline(variant);
      const E = engine.timeline(variant, { os: 0 });
      expect([T.grow0, T.dock, T.ring0, T.ring1, T.lock0, T.lock1, T.settle1]).toEqual([
        E.grow0,
        E.dock,
        E.ring0,
        E.ring1,
        E.lock0,
        E.lock1,
        E.settle1,
      ]);
    }
    const reduced = splashTimeline('reduced');
    expect(reduced.settle1).toBe(REDUCED.fade + REDUCED.settle);
    expect(reduced.settle1).toBe(engine.timeline('reduced', { os: 0 }).settle1);
  });
});

const DESTS: [SplashDestination, 'login' | 'home'][] = [
  ['signIn', 'login'],
  ['home', 'home'],
];

function targetFor(dest: SplashDestination, E: ReturnType<typeof engine.geometry>): TargetRect {
  // The engine's sign-in logo sits at (24, 128) at scale 1; its hero card is G.hero with radius 24.
  return dest === 'signIn'
    ? { x: 24, y: 128, w: 241, h: 44 }
    : { x: E.hero.x, y: E.hero.y, w: E.hero.w, h: E.hero.h };
}

describe.each(['first', 'returning'] as SplashVariant[])('the %s version', (variant) => {
  describe.each(SIZES)('at %ix%i', (W, H) => {
    const G = splashGeometry(W, H);
    const E = engine.geometry(W, H);
    const T = splashTimeline(variant);

    it.each(DESTS)('draws every frame as the engine does, handing off to %s', (dest, engineDest) => {
      const ET = engine.timeline(variant, { os: 0 });
      const ctx = { G, T, dest, target: targetFor(dest, E), heroRadius: 24 };
      for (const t of sweep(ET, 7)) {
        const at = `${variant} ${W}x${H} ${dest} t=${t}`;
        const f = splashFrame(ctx, { t, hold: 0, fallbackAt: -1 });
        const e = engine.frame(t, ET, E, { dest: engineDest });
        expect(f.exit0).toBe(ET.exit0);
        expect(f.exit1).toBe(ET.exit1);
        if (t < ET.exit0) compareStrands(f, G, e.back, at);
        if (dest === 'signIn' || t < ET.exit0) compareLockup(f, G, readLockup(e.front), at);
        else {
          // Home: the lockup fades over the first 32 % of the hand-off while the navy becomes the hero card.
          const lo = f.lockup.opacity;
          const got = readLockup(e.front);
          expect({ at, lockup: got !== null }).toEqual({ at, lockup: lo > 0 });
          if (got) compareLockup(f, G, got, at);
          for (const key of ['x', 'y', 'w', 'h', 'r'] as const) {
            near(f.surface[key], e.navy[key], EXACT, `${at} surface ${key}`);
          }
          near(f.surface.opacity, 1 - e.hero, EXACT, `${at} surface fades with the hero content`);
          near(f.surface.mix, f.handoff, EXACT, `${at} surface colour`);
        }
        const r = f.reveal;
        near(r.sheetOpacity, e.sheet.op, EXACT, `${at} sheet`);
        near(r.sheetRise, e.sheet.rise, EXACT, `${at} sheet rise`);
        near(r.headerOpacity, e.hdr.op, EXACT, `${at} header`);
        near(r.headerRise, e.hdr.rise, EXACT, `${at} header rise`);
        near(r.greeting, e.greet, EXACT, `${at} greeting`);
        r.items.forEach((item, n) => {
          near(item.opacity, e.items[n]!.op, EXACT, `${at} item ${n}`);
          near(item.rise, e.items[n]!.rise, EXACT, `${at} item ${n} rise`);
        });
        near(r.heroContent, e.hero, EXACT, `${at} hero content`);
        expect(f.finished).toBe(t >= ET.exit1);
      }
    });
  });

  it('holds the finished logo while the app is slow, with the centre light breathing as the engine does', () => {
    const G = splashGeometry(390, 844);
    const E = engine.geometry(390, 844);
    const T = splashTimeline(variant);
    const hold = 500 + 2 * 1500;
    const ET = engine.timeline(variant, { os: 0, hold });
    const ctx = { G, T, dest: 'signIn' as const, target: targetFor('signIn', E), heroRadius: 24 };
    for (let t = T.settle1; t <= ET.exit1 + 30; t += 11) {
      const f = splashFrame(ctx, { t, hold, fallbackAt: -1 });
      const e = engine.frame(t, ET, E, { dest: 'login' });
      expect(f.exit0).toBe(ET.exit0);
      compareLockup(f, G, readLockup(e.front), `hold t=${t}`);
    }
    // While still waiting nothing hands off.
    const waiting = splashFrame(ctx, { t: T.settle1 + 60_000, hold: HOLD_OPEN, fallbackAt: -1 });
    expect(waiting.handoff).toBe(0);
    expect(waiting.surface.opacity).toBe(1);
    expect(waiting.finished).toBe(false);
  });
});

describe('the reduced and static versions', () => {
  it.each(SIZES)('fade, hold and dissolve as the engine does at %ix%i', (W, H) => {
    const G = splashGeometry(W, H);
    const E = engine.geometry(W, H);
    const T = splashTimeline('reduced');
    const ET = engine.timeline('reduced', { os: 0 });
    for (const dest of ['signIn', 'home', 'none'] as const) {
      const ctx = {
        G,
        T,
        dest,
        target: dest === 'none' ? { x: 0, y: 0, w: 0, h: 0 } : targetFor(dest, E),
        heroRadius: 24,
      };
      for (let t = 0; t <= ET.exit1 + 40; t += 9) {
        const at = `reduced ${dest} t=${t}`;
        const f = splashFrame(ctx, { t, hold: 0, fallbackAt: -1 });
        const e = engine.frame(t, ET, E, { dest: dest === 'home' ? 'home' : 'login' });
        expect(f.exit0).toBe(ET.exit0);
        expect(f.exit1).toBe(ET.exit1);
        near(f.surface.opacity, e.cover, EXACT, `${at} navy`);
        const seed = elements(e.front).find((el) => el.a.r === String(Math.round(5 * G.u * 100) / 100));
        const seedOpacity =
          seed && seed.a.cx === String(Math.round(G.cx * 100) / 100) ? num(seed.a, 'opacity') : 0;
        near(f.seedOpacity, seedOpacity, R2, `${at} seed`);
        // The engine's second lockup ('b') belongs to its own sign-in header, which the app doesn't have.
        const lockup = readLockup(e.front, 'a');
        const pd = 1 - e.cover;
        const wantLockup = f.fullLockupOpacity > 0 && pd < 1;
        expect({ at, lockup: lockup !== null }).toEqual({ at, lockup: wantLockup });
        if (lockup) {
          near(G.lockX, lockup.tx, R2, `${at} x`);
          near(G.lockY, lockup.ty, R2, `${at} y`);
          near(f.fullLockupOpacity, lockup.op, R2, `${at} opacity`);
        }
        expect(f.animatedOpacity).toBe(0);
        expect(f.finished).toBe(t >= ET.exit1);
      }
    }
  });

  it('shows the static lockup until the app is ready, then dissolves', () => {
    const G = splashGeometry(390, 844);
    const T = splashTimeline('static');
    const ctx = { G, T, dest: 'home' as const, target: { x: 20, y: 118, w: 350, h: 253 }, heroRadius: 12 };
    const waiting = splashFrame(ctx, { t: 5000, hold: HOLD_OPEN, fallbackAt: -1 });
    expect([waiting.fullLockupOpacity, waiting.surface.opacity, waiting.finished]).toEqual([1, 1, false]);
    const half = splashFrame(ctx, { t: 300 + REDUCED.exit / 2, hold: 300, fallbackAt: -1 });
    expect(half.fullLockupOpacity).toBeGreaterThan(0);
    expect(half.fullLockupOpacity).toBeLessThan(1);
    expect(splashFrame(ctx, { t: 300 + REDUCED.exit, hold: 300, fallbackAt: -1 }).finished).toBe(true);
  });
});

describe('hand-off details of the app', () => {
  const G = splashGeometry(390, 844);
  const T = splashTimeline('first');

  it('lands the lockup on the measured sign-in logo at its size and colours', () => {
    const target = { x: 20, y: 140, w: 300, h: 44 };
    const ctx = { G, T, dest: 'signIn' as const, target, heroRadius: 12 };
    const end = splashFrame(ctx, { t: T.settle1 + T.params.exit, hold: 0, fallbackAt: -1 });
    expect([end.lockup.x, end.lockup.y, end.lockup.scale]).toEqual([20, 140, 1]);
    expect([end.recolour, end.surface.opacity]).toEqual([1, 0]);
    const start = splashFrame(ctx, { t: T.settle1, hold: 0, fallbackAt: -1 });
    expect([start.lockup.x, start.lockup.y, start.lockup.scale]).toEqual([G.lockX, G.lockY, G.k]);
  });

  it('lands the wordmark on the sign-in logo text as measured on a phone', () => {
    // Measured on Android at 360 × 800 dp, 2.625 pixels per point: the logo's height is rounded to whole pixels
    // (44.19). Its text sits 56 points right of the logo, drawn at 79 pixels (30.095 pt) on a 36 pt line centred in
    // that height, with the font's ascent and descent centred in the line: baseline 11.53 pt below the middle.
    const target = { x: 20.19, y: 112, w: 243.048, h: 44.19 };
    const G = splashGeometry(360, 800);
    const logoTextScale = liveWordmarkScale('android', 2.625, 1);
    const ctx = { G, T, dest: 'signIn' as const, target, heroRadius: 12, logoTextScale };
    const frameAt = (t: number) => splashFrame(ctx, { t, hold: 0, fallbackAt: -1 });
    const end = frameAt(T.settle1 + T.params.exit);
    expect(end.lockup.scale).toBeCloseTo(target.h / 44, 9);
    const landed = wordmarkPlacement(end.lockup);
    expect(landed.x).toBeCloseTo(target.x + 56, 9);
    expect(landed.scale).toBeCloseTo(79 / 78.75, 9);
    // The outlines' baseline, 33 down their box, on the text's.
    expect(landed.y + 33 * landed.scale).toBeCloseTo(112 + 44.19 / 2 + 11.5265, 3);

    const start = wordmarkPlacement(frameAt(T.settle1).lockup);
    expect(start.x).toBeCloseTo(G.lockX + 56 * G.k, 9);
    expect(start.y).toBeCloseTo(G.lockY, 9);
    expect(start.scale).toBeCloseTo(G.k, 9);
    // On its way it moves and shrinks steadily, without overshooting the text.
    let last = start;
    for (let i = 1; i <= 40; i++) {
      const now = wordmarkPlacement(frameAt(T.settle1 + (T.params.exit * i) / 40).lockup);
      expect(now.x).toBeLessThanOrEqual(last.x + EXACT);
      expect(now.scale).toBeLessThanOrEqual(last.scale + EXACT);
      expect(now.x).toBeGreaterThanOrEqual(landed.x - EXACT);
      last = now;
    }
  });

  it('moves the wordmark on its own only as it lands on the sign-in logo', () => {
    const cases = [
      { dest: 'signIn' as const, target: { x: 24, y: 128, w: 241, h: 44 }, drop: 0.49 },
      { dest: 'home' as const, target: { x: 20, y: 118, w: 350, h: 253 }, drop: 0 },
      { dest: 'none' as const, target: { x: 0, y: 0, w: 0, h: 0 }, drop: 0 },
    ];
    for (const { dest, target, drop } of cases) {
      const ctx = { G, T, dest, target, heroRadius: 12 };
      const times = [0, T.settle1, T.settle1 + T.params.exit / 2, T.settle1 + T.params.exit];
      const landings = times.map(
        (t) => splashFrame(ctx, { t, hold: 0, fallbackAt: -1 }).lockup.wordmarkLanding,
      );
      // On a logo of the lockup's own height, with text at 30 pt, only the text's lower baseline is left to cover:
      // it sits (30 × 1532 / 2000) / 2 = 11.49 below the logo's middle, the outlines' 33 − 22 = 11.
      expect({ dest, dx: landings.map((l) => l.dx), scale: landings.map((l) => l.scale) }).toEqual({
        dest,
        dx: [0, 0, 0, 0],
        scale: [1, 1, 1, 1],
      });
      expect({ dest, start: landings.slice(0, 2).map((l) => l.dy) }).toEqual({ dest, start: [0, 0] });
      expect(landings[2]!.dy).toBeGreaterThanOrEqual(0);
      expect(landings[2]!.dy).toBeLessThanOrEqual(drop);
      expect(landings[3]!.dy).toBeCloseTo(drop, 9);
    }
  });

  it('sizes the live wordmark as the system draws it', () => {
    // Android rounds 30 pt up to whole pixels; a larger system font size is capped, a smaller one shrinks the text.
    expect(liveWordmarkScale('android', 2.625, 1)).toBeCloseTo(79 / 78.75, 12);
    expect(liveWordmarkScale('android', 3, 1)).toBe(1);
    expect(liveWordmarkScale('android', 2.625, 1.3)).toBeCloseTo(79 / 78.75, 12);
    expect(liveWordmarkScale('android', 2.625, 0.85)).toBeCloseTo(67 / 78.75, 12);
    expect(liveWordmarkScale('ios', 3, 1.3)).toBe(1);
    expect(liveWordmarkScale('ios', 3, 0.85)).toBe(0.85);
  });

  it('contracts the navy onto the measured hero card with the card radius', () => {
    const target = { x: 20, y: 160, w: 350, h: 300 };
    const ctx = { G, T, dest: 'home' as const, target, heroRadius: 12 };
    const end = splashFrame(ctx, { t: T.settle1 + T.params.exit - 0.001, hold: 0, fallbackAt: -1 });
    expect(end.surface.x).toBeCloseTo(20, 2);
    expect(end.surface.y).toBeCloseTo(160, 2);
    expect(end.surface.w).toBeCloseTo(350, 2);
    expect(end.surface.h).toBeCloseTo(300, 2);
    expect(end.surface.r).toBeCloseTo(12, 2);
    expect(end.surface.mix).toBeCloseTo(1, 3);
  });

  it('dissolves when there is no target to land on', () => {
    for (const ctx of [
      { G, T, dest: 'none' as const, target: { x: 0, y: 0, w: 0, h: 0 }, heroRadius: 12 },
      { G, T, dest: 'home' as const, target: { x: 0, y: 0, w: 0, h: 0 }, heroRadius: 12 },
    ]) {
      const mid = splashFrame(ctx, { t: T.settle1 + REDUCED.exit / 2, hold: 0, fallbackAt: -1 });
      expect(mid.exit1 - mid.exit0).toBe(REDUCED.exit);
      expect(mid.surface).toMatchObject({ x: 0, y: 0, w: G.W, h: G.H, r: 0 });
      expect(mid.surface.opacity).toBeCloseTo(mid.lockup.opacity, 10);
      expect(mid.surface.opacity).toBeGreaterThan(0);
      expect(mid.surface.opacity).toBeLessThan(1);
      expect(mid.reveal.heroContent).toBe(1);
    }
  });

  it('falls back to the reduced version: the animated layer fades out and the finished lockup in', () => {
    const ctx = { G, T, dest: 'signIn' as const, target: { x: 24, y: 128, w: 241, h: 44 }, heroRadius: 12 };
    const fallbackAt = 180;
    const at = (t: number) => splashFrame(ctx, { t, hold: 0, fallbackAt });
    const before = splashFrame(ctx, { t: fallbackAt, hold: 0, fallbackAt: -1 });
    // The frozen animated layer is the frame where the switch happened.
    expect(at(fallbackAt + 500).strands).toEqual(before.strands);
    expect(at(fallbackAt).animatedOpacity).toBe(1);
    expect(at(fallbackAt + REDUCED.fade).animatedOpacity).toBe(0);
    expect(at(fallbackAt + REDUCED.fade).fullLockupOpacity).toBe(1);
    const exit0 = fallbackAt + REDUCED.fade + REDUCED.settle;
    expect(at(exit0).exit0).toBe(exit0);
    expect(at(exit0).exit1 - exit0).toBe(REDUCED.exit);
    expect(at(exit0 + REDUCED.exit).finished).toBe(true);
    expect(at(exit0 + REDUCED.exit / 2).handoff).toBe(0);
  });
});
