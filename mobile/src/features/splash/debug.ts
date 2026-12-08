import type { SplashVariant } from './timeline';

/**
 * Development builds only: `EXPO_PUBLIC_SPLASH_DEBUG`, e.g. `variant=first,freeze=470,slow=3000`.
 * - `variant`: play this version instead of the chosen one;
 * - `freeze`: stop the clock at this time in ms (key frame checks), or `h` + ms: that far into the hand-off;
 * - `slow`: report the app ready this many ms late (the slow-start hold).
 * Release builds ignore it.
 */
export interface SplashDebug {
  variant?: SplashVariant;
  freezeAt: number;
  freezeInHandoff: number;
  slowMs: number;
}

const VARIANTS: readonly SplashVariant[] = ['first', 'returning', 'reduced', 'static'];

export function parseSplashDebug(raw: string | undefined): SplashDebug {
  const debug: SplashDebug = { freezeAt: -1, freezeInHandoff: -1, slowMs: 0 };
  if (!raw) return debug;
  for (const part of raw.split(',')) {
    const [key, value = ''] = part.split('=').map((s) => s.trim());
    const n = Number(value);
    if (key === 'variant' && (VARIANTS as readonly string[]).includes(value)) {
      debug.variant = value as SplashVariant;
    } else if (key === 'freeze' && value.startsWith('h') && Number(value.slice(1)) >= 0) {
      debug.freezeInHandoff = Number(value.slice(1));
    } else if (key === 'freeze' && Number.isFinite(n) && n >= 0) {
      debug.freezeAt = n;
    } else if (key === 'slow' && Number.isFinite(n) && n > 0) {
      debug.slowMs = n;
    }
  }
  return debug;
}

export const splashDebug: SplashDebug = __DEV__
  ? parseSplashDebug(process.env.EXPO_PUBLIC_SPLASH_DEBUG)
  : { freezeAt: -1, freezeInHandoff: -1, slowMs: 0 };
