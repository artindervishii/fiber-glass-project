import { advanceClock, CLOCK_START, holdFor, skipClock, type ClockState } from '../clock';
import { HOLD_OPEN } from '../frame';
import { BREATH, REDUCED } from '../spec';
import { splashTimeline } from '../timeline';

const first = splashTimeline('first');
const started: ClockState = { ...CLOCK_START, started: true };

/** Runs the clock at a steady frame interval while `ready(t)` says whether the app is ready. */
function run(
  state: ClockState,
  frameMs: number,
  frames: number,
  ready: (t: number) => boolean = () => true,
  freezeAt = -1,
  T = first,
  freezeInHandoff = -1,
): ClockState {
  let s = advanceClock(state, 0, { T, ready: ready(state.t), freezeAt, freezeInHandoff });
  for (let n = 1; n < frames; n++)
    s = advanceClock(s, frameMs, { T, ready: ready(s.t), freezeAt, freezeInHandoff });
  return s;
}

describe('splash clock', () => {
  it('waits until the launch frame is gone, then counts frame time from 0', () => {
    expect(advanceClock(CLOCK_START, 16, { T: first, ready: true, freezeAt: -1, freezeInHandoff: -1 })).toBe(
      CLOCK_START,
    );
    const s = run(started, 16, 11);
    expect(s.t).toBe(160);
  });

  it('caps a long frame so a stall does not jump the animation', () => {
    const s = advanceClock(started, 500, { T: first, ready: false, freezeAt: -1, freezeInHandoff: -1 });
    expect(s.t).toBe(64);
  });

  it('hands off right after settling when the app was ready in time', () => {
    const s = run(started, 16, 3);
    expect(s.hold).toBe(0);
  });

  it('waits for the end of the current breath when the app becomes ready during the hold', () => {
    expect(holdFor(first, -1, 300)).toBe(300);
    expect(holdFor(first, -1, 900)).toBe(BREATH.delayMs + BREATH.periodMs);
    expect(holdFor(first, -1, 2100)).toBe(BREATH.delayMs + 2 * BREATH.periodMs);
    // Nothing breathes in the reduced version or after falling back to it.
    expect(holdFor(splashTimeline('reduced'), -1, 900)).toBe(900);
    expect(holdFor(first, 100, 900)).toBe(900);

    const readyAt = first.settle1 + 900;
    const s = run(started, 10, 300, (t) => t >= readyAt);
    expect(s.hold).toBe(BREATH.delayMs + BREATH.periodMs);
  });

  it('keeps holding while the app is not ready', () => {
    const s = run(started, 16, 400, () => false);
    expect(s.hold).toBe(HOLD_OPEN);
    expect(s.t).toBeGreaterThan(first.settle1 + 3000);
  });

  describe('tap to skip', () => {
    it('fast-forwards to the hand-off when the app is ready', () => {
      let s = run(started, 16, 20);
      s = skipClock(s, first);
      expect(s.skipping).toBe(true);
      s = run(s, 16, 40);
      expect(s.skipping).toBe(false);
      // 40 frames at 7× would pass 4000 ms; the skip stops exactly at the hand-off and then runs normally.
      expect(s.t).toBeLessThan(first.settle1 + 16 * 40);
      expect(s.t).toBeGreaterThanOrEqual(first.settle1);
    });

    it('stops at the settled logo while the app is not ready', () => {
      let s = skipClock(
        run(started, 16, 5, () => false),
        first,
      );
      s = run(s, 16, 30, () => false);
      expect(s.skipping).toBe(false);
      expect(s.t).toBeGreaterThanOrEqual(first.settle1);
      expect(s.t).toBeLessThan(first.settle1 + 16 * 30);
    });

    it('does nothing once the hand-off has started', () => {
      const s = { ...started, t: first.settle1 + 10, hold: 0 };
      expect(skipClock(s, first)).toBe(s);
    });
  });

  describe('frame rate check', () => {
    it('switches to the reduced version when the first 200 ms run below 40 fps', () => {
      const s = run(started, 50, 6);
      expect(s.fpsChecked).toBe(true);
      expect(s.fallbackAt).toBe(150);
    });

    it('keeps the full animation at 60 fps', () => {
      const s = run(started, 1000 / 60, 20);
      expect(s.fpsChecked).toBe(true);
      expect(s.fallbackAt).toBe(-1);
    });

    it('is not checked for the reduced version or while frozen for key frames', () => {
      expect(run(started, 50, 10, () => true, -1, splashTimeline('reduced')).fallbackAt).toBe(-1);
      expect(run(started, 50, 10, () => true, 470).fallbackAt).toBe(-1);
    });

    it('hands off after the reduced settle when falling back', () => {
      const s = run(started, 50, 40);
      expect(s.fallbackAt).toBe(150);
      expect(s.hold).toBe(0);
      expect(s.t).toBeGreaterThan(150 + REDUCED.fade);
    });
  });

  it('freezes at the requested time (development key frames)', () => {
    const s = run(started, 16, 200, () => false, 470);
    expect(s.t).toBe(470);
  });

  it('freezes a set time into the hand-off, wherever the hold ends (development)', () => {
    const readyAt = first.settle1 + 900;
    const s = run(started, 16, 400, (t) => t >= readyAt, -1, first, 230);
    expect(s.t).toBe(first.settle1 + BREATH.delayMs + BREATH.periodMs + 230);
    expect(s.fallbackAt).toBe(-1);
  });
});
