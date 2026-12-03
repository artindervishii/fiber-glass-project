import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { BackendUnavailableError, backendFetch, forwardedFor } from '@/lib/bff/backend';
import {
  cookieContext,
  readSessionCookies,
  type TokenResponse,
  writeDeviceCookie,
  writeMfaChallengeCookie,
} from '@/lib/bff/cookies';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { browserDeviceName } from '@/lib/bff/device';
import { bffProblem, type Problem, readJsonBody, sanitizeProblem } from '@/lib/bff/problem';
import { completeSignIn, forwardProblem, problemResponse, unavailableProblem } from '@/lib/bff/signIn';

export const dynamic = 'force-dynamic';

const LoginBody = z.object({
  login: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
  remember: z.boolean().optional(),
});

function validationProblem(error: z.ZodError): Response {
  const fieldErrors: Problem['fieldErrors'] = error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    code: issue.code === 'too_big' ? 'TOO_LONG' : issue.code === 'too_small' ? 'REQUIRED' : 'INVALID',
  }));
  return bffProblem(400, 'VALIDATION_FAILED', { fieldErrors });
}

/**
 * Password step of the dashboard sign-in (clientType WEB). Success stores the session in HttpOnly cookies.
 * When the account uses two-step sign-in the backend answers AUTH_MFA_REQUIRED with a challenge token; that
 * token goes into an HttpOnly cookie for POST /api/auth/mfa/verify and the browser only sees the code.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');
  const raw = (await readJsonBody(request)) ?? null;
  const parsed = LoginBody.safeParse(raw);
  if (!parsed.success) return validationProblem(parsed.error);

  const context = cookieContext(request.headers);
  const existing = readSessionCookies(request.cookies, context);
  const deviceId = existing.deviceId ?? crypto.randomUUID();
  const newDeviceId = existing.deviceId ? undefined : deviceId;
  const persistent = parsed.data.remember ?? false;

  let upstream: Response;
  try {
    upstream = await backendFetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        login: parsed.data.login,
        password: parsed.data.password,
        deviceId,
        deviceName: browserDeviceName(request.headers.get('user-agent')),
        clientType: 'WEB',
      }),
      forwardedFor: forwardedFor(request.headers),
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) return unavailableProblem(error, 'Sign-in');
    throw error;
  }

  if (upstream.ok) {
    const tokens = (await upstream.json()) as TokenResponse;
    return completeSignIn(tokens, context, { persistent, newDeviceId });
  }

  if (upstream.status === 403) {
    const body = (await readJsonBody(upstream.clone())) as
      { code?: string; mfaChallengeToken?: unknown; mfaChallengeExpiresAt?: unknown } | undefined;
    if (body?.code === 'AUTH_MFA_REQUIRED' && typeof body.mfaChallengeToken === 'string') {
      const response = problemResponse(sanitizeProblem(body, 403), 403);
      writeMfaChallengeCookie(response.cookies, context, {
        token: body.mfaChallengeToken,
        expiresAt: typeof body.mfaChallengeExpiresAt === 'string' ? body.mfaChallengeExpiresAt : undefined,
        persistent,
      });
      // The challenge belongs to this device ID; keep it so the session that follows refreshes with it.
      if (newDeviceId) writeDeviceCookie(response.cookies, context, newDeviceId);
      return response;
    }
  }
  return forwardProblem(upstream, 'Sign-in');
}
