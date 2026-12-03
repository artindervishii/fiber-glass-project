/** Server-side configuration of the dashboard server (BFF). Never imported by browser code. */

export class BffConfigError extends Error {
  override name = 'BffConfigError';
}

/** Backend base URL, e.g. http://localhost:8080 (without /api/v1). */
export function backendUrl(): string {
  const url = process.env.BACKEND_URL;
  if (!url) throw new BffConfigError('BACKEND_URL is not set');
  return url.replace(/\/+$/, '');
}

/** Optional public origin of the dashboard (e.g. https://admin.example.com); when set, it is the only allowed Origin. */
export function appOrigin(): string | undefined {
  const origin = process.env.APP_ORIGIN?.trim();
  return origin ? origin.replace(/\/+$/, '') : undefined;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Upstream request timeout. Report downloads can take a while. */
export const BACKEND_TIMEOUT_MS = 30_000;

/** Refresh the access token when it expires within this many seconds. */
export const ACCESS_REFRESH_SKEW_SECONDS = 30;
