import { NextResponse } from 'next/server';
import { TIME_ZONE_COOKIE, validTimeZone } from '@/i18n/timeZone';
import type { SignInResult } from '@/lib/auth/types';
import { BackendUnavailableError, backendFetch } from './backend';
import { type CookieContext, type TokenResponse, writeDeviceCookie, writeSessionCookies } from './cookies';
import { bffLog } from './log';
import { bffProblem, readJsonBody, sanitizeProblem } from './problem';

/** Time zone cookies last as long as the browser allows; the value is refreshed at every sign-in. */
const TIME_ZONE_MAX_AGE = 400 * 24 * 60 * 60;

/**
 * Finishes a sign-in (password, or password plus code): stores the tokens in HttpOnly cookies and tells the
 * browser only what to do next. Tokens never appear in the response body.
 */
export async function completeSignIn(
  tokens: TokenResponse,
  context: CookieContext,
  options: { persistent: boolean; newDeviceId?: string },
): Promise<NextResponse> {
  const result: SignInResult = {
    mustChangePassword: tokens.mustChangePassword,
    mfaSetupRequired: tokens.mfaSetupRequired,
    language: tokens.user.language,
  };
  const response = NextResponse.json(result, { headers: { 'cache-control': 'no-store' } });
  writeSessionCookies(response.cookies, context, tokens, options.persistent);
  if (options.newDeviceId) writeDeviceCookie(response.cookies, context, options.newDeviceId);
  await writeTimeZoneCookie(response.cookies, context, tokens);
  return response;
}

/**
 * Remembers the user's time zone for formatting. Sessions that must first choose a password or set up two-step
 * sign-in have none yet; the refresh that lifts the restriction calls this again.
 */
export async function writeTimeZoneCookie(
  cookies: NextResponse['cookies'],
  context: CookieContext,
  tokens: TokenResponse,
): Promise<void> {
  const timeZone = await profileTimeZone(tokens);
  if (!timeZone) return;
  cookies.set(TIME_ZONE_COOKIE, timeZone, {
    path: '/',
    sameSite: 'strict',
    secure: context.secure,
    httpOnly: true,
    maxAge: TIME_ZONE_MAX_AGE,
  });
}

/** The user's time zone for formatting; restricted sessions and accounts without an employee record have none. */
async function profileTimeZone(tokens: TokenResponse): Promise<string | undefined> {
  if (!tokens.user.employeeId || tokens.mustChangePassword || tokens.mfaSetupRequired) return undefined;
  try {
    const response = await backendFetch('/api/v1/me', { accessToken: tokens.accessToken });
    if (!response.ok) return undefined;
    const me = (await response.json()) as { timeZone?: string };
    return validTimeZone(me.timeZone);
  } catch (error) {
    if (error instanceof BackendUnavailableError) return undefined;
    throw error;
  }
}

/** The backend could not be reached during a sign-in step. */
export function unavailableProblem(error: BackendUnavailableError, step: string): Response {
  bffLog.warn(`${step}: backend unavailable`, { reason: error.reason });
  return bffProblem(error.reason === 'timeout' ? 504 : 503, 'INTERNAL_ERROR');
}

/** Passes a backend problem on without anything but the documented fields (no tokens, no detail). */
export async function forwardProblem(upstream: Response, step: string): Promise<NextResponse> {
  const problem = sanitizeProblem(await readJsonBody(upstream), upstream.status);
  if (upstream.status >= 500) {
    bffLog.warn(`${step} failed upstream`, { status: upstream.status, reference: problem.reference });
  }
  return problemResponse(problem, upstream.status);
}

export function problemResponse(problem: object, status: number): NextResponse {
  return new NextResponse(JSON.stringify(problem), {
    status,
    headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' },
  });
}
