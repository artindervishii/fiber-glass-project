import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BackendUnavailableError, backendFetch, forwardedFor } from '@/lib/bff/backend';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { bffProblem, readJsonBody } from '@/lib/bff/problem';
import { forwardProblem, unavailableProblem } from '@/lib/bff/signIn';

export const dynamic = 'force-dynamic';

const token = z.string().trim().min(1).max(100);

/** The public password calls, with the bodies the backend takes (no session needed). */
const ACTIONS = {
  forgot: z.object({ login: z.string().trim().min(1).max(254), language: z.enum(['en', 'de', 'sq']) }),
  'token-info': z.object({ token }),
  reset: z.object({ token, newPassword: z.string().min(8).max(128) }),
} as const;

type Action = keyof typeof ACTIONS;

function isAction(value: string): value is Action {
  return Object.hasOwn(ACTIONS, value);
}

/**
 * Forgot password, and the set-password page behind reset and invitation links. The link's token arrives in
 * the page's URL fragment and is posted here, so it never appears in a server log or a Referer header.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!isAction(action)) return bffProblem(404, 'NOT_FOUND');
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');

  const parsed = ACTIONS[action].safeParse((await readJsonBody(request)) ?? null);
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => ({
      field: String(issue.path[0] ?? 'body'),
      code: fieldErrorCode(issue),
    }));
    return bffProblem(400, 'VALIDATION_FAILED', { fieldErrors });
  }

  let upstream: Response;
  try {
    upstream = await backendFetch(`/api/v1/auth/password/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      forwardedFor: forwardedFor(request.headers),
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) return unavailableProblem(error, `Password ${action}`);
    throw error;
  }

  if (!upstream.ok) {
    const response = await forwardProblem(upstream, `Password ${action}`);
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) response.headers.set('retry-after', retryAfter);
    return response;
  }
  if (action !== 'token-info') return new NextResponse(null, { status: upstream.status });
  return NextResponse.json(await upstream.json(), { headers: { 'cache-control': 'no-store' } });
}

/**
 * The password rules (`policy`) for the hints of every form that sets a password, signed in or not. The backend
 * answers without a session; nothing personal is in it.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== 'policy') return bffProblem(404, 'NOT_FOUND');

  let upstream: Response;
  try {
    upstream = await backendFetch('/api/v1/auth/password/policy', {
      method: 'GET',
      forwardedFor: forwardedFor(request.headers),
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) return unavailableProblem(error, 'Password policy');
    throw error;
  }
  if (!upstream.ok) return forwardProblem(upstream, 'Password policy');
  return NextResponse.json(await upstream.json(), { headers: { 'cache-control': 'no-store' } });
}

/** Maps a schema issue to the contract's field error codes; the password's length has its own messages. */
function fieldErrorCode(issue: z.core.$ZodIssue): 'REQUIRED' | 'TOO_SHORT' | 'TOO_LONG' | 'INVALID' {
  const password = issue.path[0] === 'newPassword';
  if (issue.code === 'too_small') return password ? 'TOO_SHORT' : 'REQUIRED';
  if (issue.code === 'too_big') return 'TOO_LONG';
  if (issue.code === 'invalid_type' && issue.input === undefined) return 'REQUIRED';
  return 'INVALID';
}
