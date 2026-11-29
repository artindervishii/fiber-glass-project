/**
 * Local expiry time (device clock) for an access token. Uses the JWT's own lifetime (exp - iat) counted
 * from when we received it, so a wrong device clock does not make every token look expired. Falls back to
 * the server's absolute `accessTokenExpiresAt`.
 */
export function localAccessTokenExpiry(
  accessToken: string,
  expiresAtIso: string,
  receivedAt: number,
): number {
  const claims = decodeJwtPayload(accessToken);
  if (claims && typeof claims.exp === 'number' && typeof claims.iat === 'number' && claims.exp > claims.iat) {
    return receivedAt + (claims.exp - claims.iat) * 1000;
  }
  const absolute = Date.parse(expiresAtIso);
  return Number.isNaN(absolute) ? receivedAt : absolute;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const parsed: unknown = JSON.parse(atob(base64));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    // Not a decodable JWT: caller falls back to the server-provided expiry.
    return null;
  }
}
