/**
 * Sign-in steps. Choosing a new password and setting up two-step sign-in need the restricted session the
 * password step created, so those two are not public paths.
 */
export const AUTH_ROUTES = {
  signIn: '/sign-in',
  sessionExpired: '/session-expired',
  twoStep: '/two-step',
  twoStepSetup: '/two-step-setup',
  changePassword: '/change-password',
  accessDenied: '/access-denied',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  acceptInvitation: '/accept-invitation',
} as const;

/** Pages reachable without a session. */
export const PUBLIC_PATHS = [
  '/sign-in',
  '/session-expired',
  '/forgot-password',
  '/reset-password',
  '/two-step',
  '/accept-invitation',
] as const;

/** Pages that render with or without a session. */
export const SESSION_OPTIONAL_PATHS = ['/access-denied'] as const;

function matches(pathname: string, paths: readonly string[]): boolean {
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isPublicPath(pathname: string): boolean {
  return matches(pathname, PUBLIC_PATHS);
}

export function isSessionOptionalPath(pathname: string): boolean {
  return matches(pathname, SESSION_OPTIONAL_PATHS);
}

/** `path?next=…` when there is somewhere to return to other than the dashboard. */
export function withNext(path: string, next: string | null | undefined): string {
  const target = safeNextPath(next);
  return target === '/' ? path : `${path}?next=${encodeURIComponent(target)}`;
}

/** A same-site path to return to after signing in; anything else falls back to the dashboard. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  if (value.startsWith('/api/') || isPublicPath(value.split('?')[0]!)) return '/';
  return value;
}
