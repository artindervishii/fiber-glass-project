// The overlay's wiring: every animated part must follow the splash clock on its own, without React rendering
// the overlay again. (The strands once read the frame through a helper worklet, so Reanimated never re-ran
// them and they froze at whatever the last render showed.)

import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { renderWithProviders } from '@/components/__tests__/renderWithProviders';
import { buildTheme, palettes } from '@/theme';

import { CLOCK_START } from '../clock';
import { HOLD_OPEN, splashFrame } from '../frame';
import { splashGeometry } from '../geometry';
import { svgFit, SYMBOL_PAD } from '../Lockup';
import { SYMBOL } from '../spec';
import { splashColors } from '../SplashHost';
import { splashClock, splashTarget } from '../store';
import { SplashOverlay, strandLayer, type SplashColors, type StrandLayer } from '../SplashOverlay';
import { splashTimeline } from '../timeline';
import { WORDMARK_BOX } from '../wordmark';

// The test sets the clock itself; Reanimated's test environment has no frame callbacks.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useFrameCallback: () => undefined,
}));

const c = palettes.light;
const COLORS: SplashColors = {
  navy: c.brandNavy,
  light: c.brandFiberCyan,
  accent: c.brandSafetyOrange,
  white: c.brandWhite,
  card: c.surfaceDefault,
  logoInk: c.brandNavy,
  logoCentre: c.accentDefault,
  logoAccent: c.brandSafetyOrange,
};
const LAYERS: StrandLayer[] = ['rest', 'lit', 'tail', 'tip'];
const G = splashGeometry(390, 844);
const T = splashTimeline('first');

type Props = Record<string, unknown>;
type Fiber = { memoizedProps: { jestAnimatedProps?: { value: Props } } | null; return: Fiber | null };

/** The animated props Reanimated keeps for a host element in tests (on its nearest animated component). */
function animatedProps(fiber: Fiber | null): Props | undefined {
  for (let f = fiber; f; f = f.return) {
    const value = f.memoizedProps?.jestAnimatedProps?.value;
    if (value) return value;
  }
  return undefined;
}

/** The strand layers in render order: animated paths with path data and opacity but no animated stroke. */
function strandPaths(): Props[] {
  return screen.container
    .queryAll((node) => node.type === 'RNSVGPath')
    .map((node) => animatedProps(node.unstable_fiber as Fiber | null))
    .filter((props): props is Props => !!props && 'd' in props && !('stroke' in props));
}

beforeEach(() => {
  jest.useFakeTimers();
  splashClock.value = CLOCK_START;
  splashTarget.value = { x: 0, y: 0, w: 0, h: 0 };
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

function renderOverlay(colors: SplashColors = COLORS) {
  return renderWithProviders(
    <SplashOverlay
      G={G}
      T={T}
      dest="signIn"
      colors={colors}
      heroRadius={12}
      freezeAt={470}
      freezeInHandoff={-1}
      onFirstFrame={() => undefined}
      onFinished={() => undefined}
    />,
  );
}

it('draws the strands for the clock time, not for the last render', async () => {
  await renderOverlay();
  // Before the clock starts the strands are hidden.
  expect(strandPaths()).toHaveLength(4 * G.cores.length);
  expect(strandPaths().every((p) => p.d === 'M0 0')).toBe(true);

  await act(async () => {
    splashClock.value = { ...CLOCK_START, started: true, t: 470 };
    jest.advanceTimersByTime(50);
  });

  const frame = splashFrame(
    { G, T, dest: 'signIn', target: splashTarget.value, heroRadius: 12 },
    { t: 470, hold: HOLD_OPEN, fallbackAt: -1 },
  );
  const expected = G.cores.flatMap((_, i) => LAYERS.map((layer) => strandLayer(frame, i, layer)));
  const actual = strandPaths();
  expect(actual).toHaveLength(expected.length);
  expect(expected.some((p) => p.d !== 'M0 0')).toBe(true);
  actual.forEach((props, k) => {
    expect(props.d).toBe(expected[k]!.d);
    expect(props.strokeOpacity).toBeCloseTo(expected[k]!.strokeOpacity, 6);
  });
});

it('starts the skip when the splash is tapped', async () => {
  await renderOverlay();
  await act(async () => {
    splashClock.value = { ...CLOCK_START, started: true, t: 300 };
  });

  await act(async () => {
    fireEvent.press(screen.getByTestId('splash-skip'));
    jest.runOnlyPendingTimers();
  });

  expect(splashClock.value.skipping).toBe(true);
  expect(splashClock.value.t).toBe(300);
});

type Node = ReturnType<typeof screen.container.queryAll>[number];

/** The splash drawings with a viewBox (wordmark and symbol), with the View that sizes them. */
function viewBoxDrawings(): { svg: Node; frame: Node }[] {
  return screen.container
    .queryAll(
      (node) => typeof node.type === 'string' && node.type.startsWith('RNSVGSvg') && 'vbWidth' in node.props,
    )
    .map((svg) => {
      let frame = svg.parent;
      while (frame && frame.type !== 'View') frame = frame.parent;
      return { svg, frame: frame! };
    });
}

it('lays the splash drawings out at whole points and scales them to their exact size', async () => {
  // react-native-svg parseInt()s a numeric width and height, so a drawing laid out at 224.2 points was drawn at
  // 224 and the viewBox shrank into it. At 390 points wide the lockup's scale (1.18) makes every size fractional.
  await renderOverlay();
  const box = SYMBOL.grid + 2 * SYMBOL_PAD;
  const exact: Record<number, [number, number]> = {
    [WORDMARK_BOX.width]: [WORDMARK_BOX.width * G.k, WORDMARK_BOX.height * G.k],
    [box]: [box * G.u, box * G.u],
  };
  const drawings = viewBoxDrawings();
  // The animated lockup and the static one each have a wordmark and a symbol.
  expect(drawings.map(({ svg }) => svg.props.vbWidth).sort()).toEqual(
    [WORDMARK_BOX.width, WORDMARK_BOX.width, box, box].sort(),
  );
  for (const { svg, frame } of drawings) {
    const [width, height] = exact[svg.props.vbWidth as number]!;
    expect(Number.isInteger(width) && Number.isInteger(height)).toBe(false);
    const { bbWidth, bbHeight } = svg.props as { bbWidth: number; bbHeight: number };
    expect([Number.isInteger(bbWidth), Number.isInteger(bbHeight)]).toEqual([true, true]);
    expect(StyleSheet.flatten(svg.props.style)).toMatchObject({ width: bbWidth, height: bbHeight });
    expect(svg.props.align).toBe('none');
    const style = StyleSheet.flatten(frame.props.style);
    expect(style).toMatchObject({ width: bbWidth, height: bbHeight, transformOrigin: 'left top' });
    const [{ scaleX }, { scaleY }] = style.transform as [{ scaleX: number }, { scaleY: number }];
    expect(bbWidth * scaleX).toBeCloseTo(width, 9);
    expect(bbHeight * scaleY).toBeCloseTo(height, 9);
  }
});

it('fits a drawing at the next whole size up, so it is only ever made smaller', () => {
  for (const [W, H] of [
    [390, 844],
    [360, 800],
    [320, 568],
    [393, 873],
  ] as const) {
    const { k, u } = splashGeometry(W, H);
    for (const size of [
      WORDMARK_BOX.width * k,
      WORDMARK_BOX.height * k,
      (SYMBOL.grid + 2 * SYMBOL_PAD) * u,
      44,
      52,
    ]) {
      const fit = svgFit(size, size / 2);
      expect([Number.isInteger(fit.width), Number.isInteger(fit.height)]).toEqual([true, true]);
      expect(fit.width * fit.scaleX).toBeCloseTo(size, 9);
      expect(fit.height * fit.scaleY).toBeCloseTo(size / 2, 9);
      expect(fit.scaleX).toBeLessThanOrEqual(1);
      expect(fit.scaleX).toBeGreaterThan(1 - 1 / fit.width);
      if (Number.isInteger(size)) expect(fit).toMatchObject({ width: size, scaleX: 1 });
    }
  }
});

/** The six fibre cores in render order: animated circles with a radius and a fill (blooms have no fill). */
function corePaints(): Props[] {
  return screen.container
    .queryAll((node) => node.type === 'RNSVGCircle')
    .map((node) => animatedProps(node.unstable_fiber as Fiber | null))
    .filter((props): props is Props => !!props && 'r' in props && 'fill' in props);
}

/** `#RRGGBB` or `rgba(r, g, b, a)` as [r, g, b]. */
function rgb(color: unknown): number[] {
  const text = String(color);
  if (text.startsWith('#')) return (text.slice(1, 7).match(/../g) ?? []).map((pair) => parseInt(pair, 16));
  return (text.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
}

it.each(['light', 'dark'] as const)(
  'keeps the accent core orange as it lands on the %s sign-in logo',
  async (scheme) => {
    const colors = splashColors(buildTheme(scheme));
    const orange = rgb(palettes[scheme].brandSafetyOrange);
    const accent = G.cores.findIndex((core) => core.accent);
    // The sign-in logo, measured (without a target the splash dissolves instead of landing).
    splashTarget.value = { x: 20, y: 112, w: 241, h: 44 };
    const { exit0, exit1 } = splashFrame(
      { G, T, dest: 'signIn', target: splashTarget.value, heroRadius: 12 },
      { t: T.settle1, hold: 0, fallbackAt: -1 },
    );
    await renderOverlay(colors);

    for (const t of [exit0, (exit0 + exit1) / 2, exit1]) {
      await act(async () => {
        splashClock.value = { ...CLOCK_START, started: true, t, hold: 0 };
        jest.advanceTimersByTime(50);
      });
      const cores = corePaints();
      expect(cores).toHaveLength(G.cores.length);
      expect({ t, fill: rgb(cores[accent]!.fill) }).toEqual({ t, fill: orange });
    }
    // Landed: the other cores have taken the logo's ink, so the hand-off did recolour.
    expect(rgb(corePaints()[accent === 0 ? 1 : 0]!.fill)).toEqual(rgb(colors.logoInk));
  },
);
