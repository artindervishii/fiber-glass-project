import { NextResponse, type NextRequest } from 'next/server';
import { isPublicPath, isSessionOptionalPath, safeNextPath } from '@/lib/auth/routes';
import { forwardedFor } from '@/lib/bff/backend';
import {
  clearSessionCookies,
  cookieContext,
  cookieNames,
  readSessionCookies,
  writeSessionCookies,
} from '@/lib/bff/cookies';
import { contentSecurityPolicy, newNonce, tileOrigin } from '@/lib/bff/csp';
import { resolveSession } from '@/lib/bff/session';

/**
 * Runs before every page request: sets the nonce-based Content-Security-Policy and protects pages. Signed-out
 * visitors go to sign-in, ended sessions to "Session expired"; an access token that is about to expire is
 * refreshed here so the page renders with a valid one. Permission checks (canUseDashboard) happen in the
 * protected layout, which asks the backend.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const nonce = newNonce();
  const csp = contentSecurityPolicy(nonce, {
    development: process.env.NODE_ENV === 'development',
    tiles: tileOrigin(process.env.NEXT_PUBLIC_MAP_TILE_URL),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  const withCsp = (response: NextResponse) => {
    response.headers.set('content-security-policy', csp);
    return response;
  };
  const pass = () => withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  const redirect = (pathname: string, next?: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = next && next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
    return withCsp(NextResponse.redirect(url));
  };

  const { pathname, search } = request.nextUrl;
  const context = cookieContext(request.headers);
  const cookies = readSessionCookies(request.cookies, context);

  if (isSessionOptionalPath(pathname)) return pass();
  if (isPublicPath(pathname)) {
    if (pathname === '/sign-in' && cookies.refreshToken) {
      return redirect(safeNextPath(request.nextUrl.searchParams.get('next')));
    }
    return pass();
  }

  const here = `${pathname}${search}`;
  if (!cookies.refreshToken && request.headers.get('sec-fetch-site') === 'cross-site') {
    // SameSite=Strict cookies are not sent on a navigation from another site (a link in an email). Reload
    // once from this origin so they are, instead of asking a signed-in user to sign in again.
    return withCsp(
      new NextResponse('<!doctype html><meta http-equiv="refresh" content="0">', {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      }),
    );
  }

  const state = await resolveSession(request.cookies, context, {
    forwardedFor: forwardedFor(request.headers),
  });
  switch (state.kind) {
    case 'signed-out': {
      if (!state.hadSession) return redirect('/sign-in', here);
      const response = redirect('/session-expired', here);
      clearSessionCookies(response.cookies, context);
      return response;
    }
    case 'expired': {
      const response = redirect('/session-expired', here);
      clearSessionCookies(response.cookies, context);
      return response;
    }
    case 'unavailable':
      // The layout shows the "server unavailable" state when it cannot reach the backend either.
      return pass();
    case 'active': {
      if (!state.refreshed) return pass();
      // Let this request's server components see the new token, and store it in the browser.
      const names = cookieNames(context);
      request.cookies.set(names.access, state.refreshed.accessToken);
      request.cookies.set(names.refresh, state.refreshed.refreshToken);
      requestHeaders.set('cookie', request.cookies.toString());
      const response = pass();
      writeSessionCookies(response.cookies, context, state.refreshed, state.persistent);
      return response;
    }
  }
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
