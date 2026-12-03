import { NextResponse, type NextRequest } from 'next/server';
import { BackendUnavailableError, backendFetch, forwardedFor } from '@/lib/bff/backend';
import { clearSessionCookies, cookieContext, readSessionCookies } from '@/lib/bff/cookies';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { bffLog } from '@/lib/bff/log';
import { bffProblem } from '@/lib/bff/problem';

export const dynamic = 'force-dynamic';

/** Ends the session on the backend (best effort) and always clears the browser's session cookies. */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');
  const context = cookieContext(request.headers);
  const { refreshToken } = readSessionCookies(request.cookies, context);
  if (refreshToken) {
    try {
      const upstream = await backendFetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        forwardedFor: forwardedFor(request.headers),
      });
      if (!upstream.ok) bffLog.warn('Sign-out rejected upstream', { status: upstream.status });
    } catch (error) {
      if (!(error instanceof BackendUnavailableError)) throw error;
      bffLog.warn('Sign-out: backend unavailable, cookies cleared anyway', { reason: error.reason });
    }
  }
  const response = new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  clearSessionCookies(response.cookies, context);
  return response;
}
