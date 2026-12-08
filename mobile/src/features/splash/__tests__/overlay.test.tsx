// The overlay's wiring: every animated part must follow the splash clock on its own, without React rendering
// the overlay again. (The strands once read the frame through a helper worklet, so Reanimated never re-ran
// them and they froze at whatever the last render showed.)

import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/components/__tests__/renderWithProviders';
import { palettes } from '@/theme';

import { CLOCK_START } from '../clock';
import { HOLD_OPEN, splashFrame } from '../frame';
import { splashGeometry } from '../geometry';
import { splashClock, splashTarget } from '../store';
import { SplashOverlay, strandLayer, type SplashColors, type StrandLayer } from '../SplashOverlay';
import { splashTimeline } from '../timeline';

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
  logoAccent: c.brandNavy,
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

function renderOverlay() {
  return renderWithProviders(
    <SplashOverlay
      G={G}
      T={T}
      dest="signIn"
      colors={COLORS}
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
