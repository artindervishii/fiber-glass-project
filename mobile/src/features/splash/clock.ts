// The splash clock: animation time from frame timestamps, the tap-to-skip fast-forward, the hold while the
// app isn't ready, and the switch to the reduced version when the first 200 ms run below 40 fps.

import { HOLD_OPEN } from './frame';
import { BREATH, FPS_CHECK, MAX_FRAME_STEP_MS, REDUCED, SKIP_RATE } from './spec';
import type { SplashTimeline } from './timeline';

export interface ClockState {
  /** False until the native launch frame is gone; t = 0 on the first frame after that. */
  started: boolean;
  t: number;
  /** Fast-forwarding to the hand-off after a tap. */
  skipping: boolean;
  hold: number;
  fallbackAt: number;
  /** Frame rate check over the first 200 ms of real time. */
  fpsElapsed: number;
  fpsFrames: number;
  fpsChecked: boolean;
}

export const CLOCK_START: ClockState = {
  started: false,
  t: 0,
  skipping: false,
  hold: HOLD_OPEN,
  fallbackAt: -1,
  fpsElapsed: 0,
  fpsFrames: 0,
  fpsChecked: false,
};

export interface ClockInput {
  T: SplashTimeline;
  /** The app has started and its first screen is laid out. */
  ready: boolean;
  /** Dev only: the clock stops here (key frame checks); −1 when off. */
  freezeAt: number;
  /** Dev only: the clock stops this many ms into the hand-off; −1 when off. */
  freezeInHandoff: number;
}

function animatedVersion(T: SplashTimeline): boolean {
  'worklet';
  return T.variant === 'first' || T.variant === 'returning';
}

/** When the finished lockup has rested, in this run. */
export function settleTime(T: SplashTimeline, fallbackAt: number): number {
  'worklet';
  return animatedVersion(T) && fallbackAt >= 0 ? fallbackAt + REDUCED.fade + REDUCED.settle : T.settle1;
}

/**
 * How long the lockup waits for the app after settling. Once the centre light breathes, the hand-off waits
 * for the end of the current breath, so the light is back at full strength and nothing jumps.
 */
export function holdFor(T: SplashTimeline, fallbackAt: number, waited: number): number {
  'worklet';
  const w = Math.max(0, waited);
  const breathes = animatedVersion(T) && fallbackAt < 0;
  if (!breathes || w <= BREATH.delayMs) return w;
  return BREATH.delayMs + Math.ceil((w - BREATH.delayMs) / BREATH.periodMs) * BREATH.periodMs;
}

/** One frame of the clock. `dtMs` is the time since the previous frame (0 on the first one). */
export function advanceClock(state: ClockState, dtMs: number, input: ClockInput): ClockState {
  'worklet';
  if (!state.started) return state;
  const { T, ready, freezeAt, freezeInHandoff } = input;
  const frozen = freezeAt >= 0 || freezeInHandoff >= 0;
  const next: ClockState = { ...state };

  // Frame rate over the first 200 ms of real time, animated versions only.
  if (animatedVersion(T) && !next.fpsChecked && next.fallbackAt < 0 && dtMs > 0) {
    next.fpsElapsed += dtMs;
    next.fpsFrames += 1;
    if (next.fpsElapsed >= FPS_CHECK.windowMs) {
      next.fpsChecked = true;
      const fps = (next.fpsFrames * 1000) / next.fpsElapsed;
      if (fps < FPS_CHECK.minFps && !frozen) next.fallbackAt = next.t;
    }
  }

  const settle1 = settleTime(T, next.fallbackAt);
  if (ready && next.hold === HOLD_OPEN) next.hold = holdFor(T, next.fallbackAt, next.t - settle1);

  const step = Math.min(dtMs, MAX_FRAME_STEP_MS) * (next.skipping ? SKIP_RATE : 1);
  let t = next.t + step;
  if (next.skipping) {
    const stop = next.hold === HOLD_OPEN ? settle1 : settle1 + next.hold;
    if (t >= stop) {
      t = Math.max(next.t, stop);
      next.skipping = false;
    }
  }
  if (freezeAt >= 0 && t > freezeAt) t = freezeAt;
  if (freezeInHandoff >= 0 && next.hold !== HOLD_OPEN) {
    const limit = settle1 + next.hold + freezeInHandoff;
    if (t > limit) t = Math.max(state.t, limit);
  }
  next.t = t;
  return next;
}

/** A tap anywhere: fast-forward to the hand-off (nothing to skip once it has started). */
export function skipClock(state: ClockState, T: SplashTimeline): ClockState {
  'worklet';
  const settle1 = settleTime(T, state.fallbackAt);
  const exit0 = state.hold === HOLD_OPEN ? settle1 : settle1 + state.hold;
  if (state.t >= exit0) return state;
  return { ...state, skipping: true };
}
