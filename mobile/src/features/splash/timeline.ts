import { FIRST_LAUNCH, REDUCED, RETURNING_LAUNCH, RING_GAP, type MotionParams } from './spec';

/**
 * - `first`: after install, update, sign-out, and the first cold start of a day;
 * - `returning`: any other cold start;
 * - `reduced`: the system asks for reduced motion;
 * - `static`: the finished lockup on navy, when the animation can't run.
 */
export type SplashVariant = 'first' | 'returning' | 'reduced' | 'static';

/** Where the hand-off goes: the sign-in logo, the Home hero card, or a plain dissolve. */
export type SplashDestination = 'signIn' | 'home' | 'none';

/** Times of one version, in ms from the first animated frame (motion-spec.json, variants.*.times). */
export interface SplashTimeline {
  variant: SplashVariant;
  /** Durations of the animated versions; the reduced durations otherwise. */
  params: MotionParams;
  grow0: number[];
  dock: number[];
  ring0: number;
  ring1: number;
  lock0: number;
  lock1: number;
  /** Reduced motion: the lockup has faded in. */
  fade1: number;
  /** The finished lockup has rested; the hand-off may start (later when the app isn't ready). */
  settle1: number;
}

export function splashTimeline(variant: SplashVariant): SplashTimeline {
  const params = variant === 'first' ? FIRST_LAUNCH : RETURNING_LAUNCH;
  const grow0: number[] = [];
  const dock: number[] = [];
  for (let i = 0; i < 6; i++) {
    grow0.push(params.first + i * params.stagger);
    dock.push(grow0[i]! + params.grow);
  }
  const ring0 = dock[5]! + RING_GAP;
  const ring1 = ring0 + params.ring;
  const lock1 = ring1 + params.lock;
  const animated = variant === 'first' || variant === 'returning';
  return {
    variant,
    params,
    grow0,
    dock,
    ring0,
    ring1,
    lock0: ring1,
    lock1,
    fade1: REDUCED.fade,
    settle1: animated ? lock1 + params.settle : variant === 'reduced' ? REDUCED.fade + REDUCED.settle : 0,
  };
}

/** How long the hand-off lasts: the drawn moves for the animated versions, a dissolve otherwise. */
export function exitDuration(T: SplashTimeline, dest: SplashDestination, fallingBack: boolean): number {
  'worklet';
  const animated = T.variant === 'first' || T.variant === 'returning';
  if (animated && !fallingBack && dest !== 'none') return T.params.exit;
  return REDUCED.exit;
}
