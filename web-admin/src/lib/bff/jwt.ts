/**
 * Reads the expiry of an access token without verifying it. Only used to refresh before a token runs out;
 * the backend verifies every token.
 */
export function accessTokenExpiry(token: string): number | undefined {
  const payload = token.split('.')[1];
  if (!payload) return undefined;
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown };
    return typeof json.exp === 'number' ? json.exp : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

export function expiresWithin(token: string, seconds: number, nowMs = Date.now()): boolean {
  const exp = accessTokenExpiry(token);
  if (exp === undefined) return true;
  return exp * 1000 - nowMs <= seconds * 1000;
}
