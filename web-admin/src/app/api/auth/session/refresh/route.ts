import { NextResponse, type NextRequest } from 'next/server';
import { forwardedFor } from '@/lib/bff/backend';
import { clearSessionCookies, cookieContext, writeSessionCookies } from '@/lib/bff/cookies';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { bffProblem, sanitizeProblem } from '@/lib/bff/problem';
import { resolveSession } from '@/lib/bff/session';
import { problemResponse, writeTimeZoneCookie } from '@/lib/bff/signIn';

export const dynamic = 'force-dynamic';

/**
 * Exchanges the session's tokens for fresh ones now. Used after choosing a new password or turning on
 * two-step sign-in, whose restrictions are lifted only in tokens issued afterwards.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');
  const context = cookieContext(request.headers);
  const state = await resolveSession(request.cookies, context, {
    forceRefresh: true,
    forwardedFor: forwardedFor(request.headers),
  });
  switch (state.kind) {
    case 'active': {
      const response = new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } });
      if (state.refreshed) {
        writeSessionCookies(response.cookies, context, state.refreshed, state.persistent);
        // The sign-in skipped the time zone while the session was restricted; it is known now.
        await writeTimeZoneCookie(response.cookies, context, state.refreshed);
      }
      return response;
    }
    case 'signed-out':
      return bffProblem(401, 'AUTH_REFRESH_INVALID');
    case 'expired': {
      const response = problemResponse(sanitizeProblem({ code: state.code }, 401), 401);
      clearSessionCookies(response.cookies, context);
      return response;
    }
    case 'unavailable':
      return bffProblem(503, 'INTERNAL_ERROR');
  }
}
