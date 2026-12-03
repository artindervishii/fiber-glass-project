import { ACCESS_REFRESH_SKEW_SECONDS } from './config';
import { type CookieContext, type CookieReader, readSessionCookies, type TokenResponse } from './cookies';
import { expiresWithin } from './jwt';
import { refreshSession } from './refresh';

export type SessionState =
  /** No session cookies. hadSession: this browser had one (show "session expired" rather than sign-in). */
  | { kind: 'signed-out'; hadSession: boolean }
  /** refreshed: a new token pair to store on the response. */
  | { kind: 'active'; accessToken: string; persistent: boolean; refreshed?: TokenResponse }
  /** The backend refused the refresh token (expired, revoked, account disabled). */
  | { kind: 'expired'; code: string }
  /** The backend could not be reached to refresh; the session may still be fine. */
  | { kind: 'unavailable' };

/**
 * Resolves the browser's session from its cookies, refreshing the access token when it is missing, about to
 * expire, or (forceRefresh) was just rejected as expired by the backend.
 */
export async function resolveSession(
  jar: CookieReader,
  context: CookieContext,
  options: { forceRefresh?: boolean; forwardedFor?: string } = {},
): Promise<SessionState> {
  const cookies = readSessionCookies(jar, context);
  if (!cookies.refreshToken || !cookies.deviceId) {
    return { kind: 'signed-out', hadSession: cookies.hadSession };
  }
  if (
    cookies.accessToken &&
    !options.forceRefresh &&
    !expiresWithin(cookies.accessToken, ACCESS_REFRESH_SKEW_SECONDS)
  ) {
    return { kind: 'active', accessToken: cookies.accessToken, persistent: cookies.persistent };
  }
  const result = await refreshSession(cookies.refreshToken, cookies.deviceId, options.forwardedFor);
  switch (result.kind) {
    case 'ok':
      return {
        kind: 'active',
        accessToken: result.tokens.accessToken,
        persistent: cookies.persistent,
        refreshed: result.tokens,
      };
    case 'invalid':
      return { kind: 'expired', code: result.code };
    case 'unavailable':
      return { kind: 'unavailable' };
  }
}
