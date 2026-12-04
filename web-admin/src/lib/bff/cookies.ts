import type { components } from '@/api/schema';
import { isProduction } from './config';

export type TokenResponse = components['schemas']['TokenResponse'];

/** What we need to read a cookie, satisfied by NextRequest.cookies and next/headers cookies(). */
export interface CookieReader {
  get(name: string): { value: string } | undefined;
}

/** What we need to write a cookie, satisfied by NextResponse.cookies (and NextRequest.cookies for value-only). */
export interface CookieWriter {
  set(name: string, value: string, options?: CookieOptions): unknown;
  delete(name: string): unknown;
}

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'strict' | 'lax' | 'none';
  path?: string;
  maxAge?: number;
}

export interface CookieContext {
  /** Secure cookies (and the __Host- prefix in production) everywhere except plain localhost. */
  secure: boolean;
}

export interface SessionCookieNames {
  access: string;
  refresh: string;
  device: string;
  /**
   * Marker that a session existed on this browser: tells "expired" apart from "never signed in". Holds no token:
   * `p` (remembered) or `s`, then the backend's inactivity window in minutes (`p.30`).
   */
  session: string;
  /** Two-step sign-in challenge between the password and the code (minutes at most). */
  mfaChallenge: string;
}

/** Device ID cookie lifetime (browsers cap persistent cookies at 400 days). */
const DEVICE_MAX_AGE = 400 * 24 * 60 * 60;
/** How long a remembered browser keeps the session marker after the last sign-in or refresh. */
const MARKER_MAX_AGE = 30 * 24 * 60 * 60;

export function cookieNames(context: CookieContext): SessionCookieNames {
  const prefix = isProduction() && context.secure ? '__Host-' : '';
  return {
    access: `${prefix}fg_at`,
    refresh: `${prefix}fg_rt`,
    device: `${prefix}fg_dev`,
    session: `${prefix}fg_s`,
    mfaChallenge: `${prefix}fg_mfa`,
  };
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** Host the browser used, without port. Prefers X-Forwarded-Host set by a reverse proxy. */
export function requestHost(headers: Headers): string | undefined {
  const raw = headers.get('x-forwarded-host')?.split(',')[0]?.trim() || headers.get('host')?.trim();
  return raw || undefined;
}

export function isLocalHost(host: string | undefined): boolean {
  if (!host) return false;
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]!;
  return LOCAL_HOSTS.has(name.toLowerCase()) || name.toLowerCase().endsWith('.localhost');
}

export function cookieContext(headers: Headers): CookieContext {
  return { secure: !isLocalHost(requestHost(headers)) };
}

function baseOptions(context: CookieContext, maxAge?: number): CookieOptions {
  return {
    httpOnly: true,
    secure: context.secure,
    sameSite: 'strict',
    path: '/',
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

function secondsUntil(instant: string, nowMs: number): number {
  return Math.max(0, Math.floor((Date.parse(instant) - nowMs) / 1000));
}

/**
 * Stores a token pair. A remembered sign-in keeps cookies until the refresh token expires (the backend's
 * sliding web-session window); otherwise they are session cookies that end with the browser.
 *
 * A dashboard refresh token lasts exactly the company's inactivity window, so its lifetime at issue is that window.
 * The marker keeps it for the browser's own inactivity sign-out, which only an admin could read from the settings.
 */
export function writeSessionCookies(
  jar: CookieWriter,
  context: CookieContext,
  tokens: Pick<TokenResponse, 'accessToken' | 'refreshToken' | 'refreshTokenExpiresAt'>,
  persistent: boolean,
  nowMs = Date.now(),
): void {
  const names = cookieNames(context);
  const remaining = secondsUntil(tokens.refreshTokenExpiresAt, nowMs);
  const lifetime = persistent ? remaining : undefined;
  const windowMinutes = Math.round(remaining / 60);
  jar.set(names.access, tokens.accessToken, baseOptions(context, lifetime));
  jar.set(names.refresh, tokens.refreshToken, baseOptions(context, lifetime));
  jar.set(
    names.session,
    `${persistent ? 'p' : 's'}${windowMinutes > 0 ? `.${windowMinutes}` : ''}`,
    baseOptions(context, persistent ? MARKER_MAX_AGE : undefined),
  );
}

export function clearSessionCookies(jar: CookieWriter, context: CookieContext): void {
  const names = cookieNames(context);
  for (const name of [names.access, names.refresh, names.session]) {
    jar.set(name, '', { ...baseOptions(context), maxAge: 0 });
  }
}

export function writeDeviceCookie(jar: CookieWriter, context: CookieContext, deviceId: string): void {
  jar.set(cookieNames(context).device, deviceId, baseOptions(context, DEVICE_MAX_AGE));
}

export interface SessionCookies {
  accessToken?: string;
  refreshToken?: string;
  deviceId?: string;
  persistent: boolean;
  hadSession: boolean;
  /** The backend's inactivity window in minutes, as the last sign-in or refresh gave it. */
  idleMinutes?: number;
}

export function readSessionCookies(jar: CookieReader, context: CookieContext): SessionCookies {
  const names = cookieNames(context);
  const marker = /^([ps])(?:\.(\d{1,5}))?$/.exec(jar.get(names.session)?.value ?? '');
  const idleMinutes = marker?.[2] ? Number(marker[2]) : undefined;
  return {
    accessToken: jar.get(names.access)?.value || undefined,
    refreshToken: jar.get(names.refresh)?.value || undefined,
    deviceId: jar.get(names.device)?.value || undefined,
    persistent: marker?.[1] === 'p',
    hadSession: marker !== null,
    ...(idleMinutes ? { idleMinutes } : {}),
  };
}

/** The longest a two-step challenge cookie lives, whatever the backend's expiry says. */
const MFA_CHALLENGE_MAX_AGE = 10 * 60;

export interface MfaChallenge {
  token: string;
  /** "Remember me" from the password step, applied when the code is accepted. */
  persistent: boolean;
}

/** Keeps the challenge from AUTH_MFA_REQUIRED server-side-only (HttpOnly) until the code is entered. */
export function writeMfaChallengeCookie(
  jar: CookieWriter,
  context: CookieContext,
  challenge: MfaChallenge & { expiresAt?: string },
  nowMs = Date.now(),
): void {
  const maxAge = challenge.expiresAt
    ? Math.min(MFA_CHALLENGE_MAX_AGE, secondsUntil(challenge.expiresAt, nowMs))
    : MFA_CHALLENGE_MAX_AGE;
  const value = `${challenge.persistent ? 'p' : 's'}.${challenge.token}`;
  jar.set(cookieNames(context).mfaChallenge, value, baseOptions(context, maxAge));
}

export function readMfaChallengeCookie(jar: CookieReader, context: CookieContext): MfaChallenge | undefined {
  const value = jar.get(cookieNames(context).mfaChallenge)?.value;
  const match = value ? /^([ps])\.(.+)$/.exec(value) : null;
  return match ? { persistent: match[1] === 'p', token: match[2]! } : undefined;
}

export function clearMfaChallengeCookie(jar: CookieWriter, context: CookieContext): void {
  jar.set(cookieNames(context).mfaChallenge, '', { ...baseOptions(context), maxAge: 0 });
}
