import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { BackendUnavailableError, backendFetch, forwardedFor } from '@/lib/bff/backend';
import {
  clearMfaChallengeCookie,
  cookieContext,
  readMfaChallengeCookie,
  type TokenResponse,
} from '@/lib/bff/cookies';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { bffProblem, readJsonBody, sanitizeProblem } from '@/lib/bff/problem';
import { completeSignIn, problemResponse, unavailableProblem } from '@/lib/bff/signIn';

export const dynamic = 'force-dynamic';

const VerifyBody = z.union([
  z.object({
    code: z
      .string()
      .regex(/^ *[0-9]{3} ?[0-9]{3} *$/)
      .transform((code) => code.replaceAll(' ', '')),
  }),
  z.object({ recoveryCode: z.string().trim().min(1).max(20) }),
]);

/**
 * Second step of a dashboard sign-in: the authenticator code (or a recovery code) with the challenge kept in
 * the HttpOnly cookie from the password step. Success stores the session like a password sign-in.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');
  const raw = (await readJsonBody(request)) ?? null;
  const parsed = VerifyBody.safeParse(raw);
  if (!parsed.success) {
    const field = typeof raw === 'object' && raw !== null && 'recoveryCode' in raw ? 'recoveryCode' : 'code';
    return bffProblem(400, 'VALIDATION_FAILED', { fieldErrors: [{ field, code: 'INVALID' }] });
  }

  const context = cookieContext(request.headers);
  const challenge = readMfaChallengeCookie(request.cookies, context);
  // No challenge (expired or never started): the sign-in has to start again with the password.
  if (!challenge) return bffProblem(401, 'AUTH_MFA_INVALID', { remainingAttempts: 0 });

  let upstream: Response;
  try {
    upstream = await backendFetch('/api/v1/auth/mfa/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challengeToken: challenge.token, ...parsed.data }),
      forwardedFor: forwardedFor(request.headers),
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) return unavailableProblem(error, 'Two-step sign-in');
    throw error;
  }

  if (upstream.ok) {
    const tokens = (await upstream.json()) as TokenResponse;
    const response = await completeSignIn(tokens, context, { persistent: challenge.persistent });
    clearMfaChallengeCookie(response.cookies, context);
    return response;
  }

  const problem = sanitizeProblem(await readJsonBody(upstream), upstream.status);
  const response = problemResponse(problem, upstream.status);
  if (challengeIsSpent(problem)) clearMfaChallengeCookie(response.cookies, context);
  return response;
}

/** After these answers the challenge cannot be used again and the sign-in starts over. */
function challengeIsSpent(problem: { code: string; remainingAttempts?: number }): boolean {
  if (problem.code === 'AUTH_MFA_INVALID') return problem.remainingAttempts === 0;
  return problem.code === 'AUTH_ACCOUNT_LOCKED' || problem.code === 'AUTH_ACCOUNT_DISABLED';
}
