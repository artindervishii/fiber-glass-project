import { makeMutable } from 'react-native-reanimated';
import { create } from 'zustand';

import { CLOCK_START, type ClockState } from './clock';
import type { RevealFrame, TargetRect } from './frame';
import type { SplashDestination } from './timeline';

/** The screen parts a hand-off lands on. */
export type SplashTargetId = 'signInLogo' | 'homeHero';

/** Destination parts that fade and rise in during the hand-off (motion-spec.json, tracks). */
export type SplashRevealTrack =
  'signInHeader' | 'signInContent' | 'homeGreeting' | 'homeContent' | 'homeFooter' | 'homeTabBar';

export const TARGET_OF: Record<SplashDestination, SplashTargetId | null> = {
  signIn: 'signInLogo',
  home: 'homeHero',
  none: null,
};

/** Reveal values when no splash runs: everything in place. */
export const REVEAL_IDLE: RevealFrame = {
  sheetOpacity: 1,
  sheetRise: 0,
  headerOpacity: 1,
  headerRise: 0,
  greeting: 1,
  items: [
    { opacity: 1, rise: 0 },
    { opacity: 1, rise: 0 },
    { opacity: 1, rise: 0 },
    { opacity: 1, rise: 0 },
  ],
  heroContent: 1,
};

// UI-thread state shared by the overlay and the screens it hands off to.
export const splashClock = makeMutable<ClockState>(CLOCK_START);
/** Counts frames while the splash runs; targets measure themselves on each one. */
export const splashTick = makeMutable(0);
export const splashReady = makeMutable(false);
export const splashTargetId = makeMutable<SplashTargetId | ''>('');
export const splashTarget = makeMutable<TargetRect>({ x: 0, y: 0, w: 0, h: 0 });
export const splashReveal = makeMutable<RevealFrame>(REVEAL_IDLE);
/** 1 while the moving lockup stands in for the sign-in logo. */
export const splashHidesLogo = makeMutable(0);

export type SplashPhase = 'idle' | 'running' | 'done';

interface SplashState {
  phase: SplashPhase;
  /** Targets that have been laid out. */
  laidOut: Partial<Record<SplashTargetId, true>>;
}

export const useSplashStore = create<SplashState>(() => ({ phase: 'idle', laidOut: {} }));

export function markTargetLaidOut(id: SplashTargetId): void {
  if (useSplashStore.getState().laidOut[id]) return;
  useSplashStore.setState((s) => ({ laidOut: { ...s.laidOut, [id]: true } }));
}

/** True once no splash covers the app (it finished, or never ran). */
export function useSplashFinished(): boolean {
  return useSplashStore((s) => s.phase !== 'running');
}
