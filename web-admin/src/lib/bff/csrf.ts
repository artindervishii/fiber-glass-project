import { appOrigin } from './config';
import { requestHost } from './cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

/**
 * CSRF guard for state-changing BFF routes, on top of SameSite=Strict cookies: the request must come from a
 * page of this dashboard (same Origin, and Sec-Fetch-Site same-origin when the browser sends it).
 */
export function isSameOriginRequest(headers: Headers): boolean {
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin') return false;
  const origin = headers.get('origin');
  if (!origin || !URL.canParse(origin)) return false;
  const configured = appOrigin();
  if (configured) return new URL(origin).origin === configured;
  const host = requestHost(headers);
  return host !== undefined && new URL(origin).host === host;
}
