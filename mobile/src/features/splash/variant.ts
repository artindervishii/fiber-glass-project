import { format } from 'date-fns';
import * as Application from 'expo-application';
import Storage from 'expo-sqlite/kv-store';

import { onSignedOut } from '@/features/auth/session';

import type { SplashVariant } from './timeline';

/** The last time the first-launch version played: the device's calendar day and the app build. */
const LAST_FULL_KEY = 'splash.lastFirstLaunch';
/** Set on sign-out: the next cold start plays the first-launch version. */
const SIGNED_OUT_KEY = 'splash.afterSignOut';

interface LastFirstLaunch {
  day: string;
  build: string;
}

export function currentBuild(): string {
  return `${Application.nativeApplicationVersion ?? '0'}(${Application.nativeBuildVersion ?? '0'})`;
}

function localDay(now: Date): string {
  return format(now, 'yyyy-MM-dd');
}

function readLast(): LastFirstLaunch | null {
  const raw = Storage.getItemSync(LAST_FULL_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as LastFirstLaunch).day === 'string' &&
      typeof (parsed as LastFirstLaunch).build === 'string'
    ) {
      return parsed as LastFirstLaunch;
    }
  } catch (error) {
    console.warn('Ignoring an unreadable splash record', error);
  }
  return null;
}

export interface VariantInput {
  reduceMotion: boolean;
  now: Date;
  build: string;
}

/**
 * Reduced motion wins. Otherwise the first-launch version plays after install, update and sign-out and on the
 * first cold start of a day; every other cold start gets the returning version.
 */
export function chooseSplashVariant({ reduceMotion, now, build }: VariantInput): SplashVariant {
  if (reduceMotion) return 'reduced';
  const last = readLast();
  if (!last || last.build !== build || last.day !== localDay(now)) return 'first';
  if (Storage.getItemSync(SIGNED_OUT_KEY) === '1') return 'first';
  return 'returning';
}

/** Called when the first-launch version starts playing. */
export function rememberFirstLaunch(now: Date, build: string): void {
  const record: LastFirstLaunch = { day: localDay(now), build };
  Storage.setItemSync(LAST_FULL_KEY, JSON.stringify(record));
  Storage.removeItemSync(SIGNED_OUT_KEY);
}

let signOutRegistered = false;

/** After a sign-out the next cold start plays the first-launch version. Idempotent. */
export function registerSplashSignOut(): void {
  if (signOutRegistered) return;
  signOutRegistered = true;
  onSignedOut(() => Storage.setItemSync(SIGNED_OUT_KEY, '1'));
}
