import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { BackendUnavailableError, backendFetch, clientIp } from '@/lib/bff/backend';
import {
  cookieContext,
  readSessionCookies,
  type TokenResponse,
  writeDeviceCookie,
  writeSessionCookies,
} from '@/lib/bff/cookies';
import { isSameOriginRequest } from '@/lib/bff/csrf';
import { browserDeviceName } from '@/lib/bff/device';
import { bffLog } from '@/lib/bff/log';
import { bffProblem, type Problem, readJsonBody, sanitizeProblem } from '@/lib/bff/problem';
import { TIME_ZONE_COOKIE, validTimeZone } from '@/i18n/timeZone';
import type { SignInResult } from '@/lib/auth/types';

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

export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return bffProblem(403, 'FORBIDDEN');
  const raw = (await readJsonBody(request)) ?? null;
  const parsed = LoginBody.safeParse(raw);
  if (!parsed.success) return validationProblem(parsed.error);

  const context = cookieContext(request.headers);
  const existing = readSessionCookies(request.cookies, context);
  const deviceId = existing.deviceId ?? crypto.randomUUID();
  const ip = clientIp(request.headers);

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
      clientIp: ip,
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) {
      bffLog.warn('Sign-in: backend unavailable', { reason: error.reason });
      return bffProblem(error.reason === 'timeout' ? 504 : 503, 'INTERNAL_ERROR');
    }
    throw error;
  }

  if (!upstream.ok) {
    const problem = sanitizeProblem(await readJsonBody(upstream), upstream.status);
    if (upstream.status >= 500) {
      bffLog.warn('Sign-in failed upstream', { status: upstream.status, reference: problem.reference });
    }
    return new Response(JSON.stringify(problem), {
      status: upstream.status,
      headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' },
    });
  }

  const tokens = (await upstream.json()) as TokenResponse;
  const result: SignInResult = {
    mustChangePassword: tokens.mustChangePassword,
    language: tokens.user.language,
  };
  const response = NextResponse.json(result, { headers: { 'cache-control': 'no-store' } });
  writeSessionCookies(response.cookies, context, tokens, parsed.data.remember ?? false);
  if (!existing.deviceId) writeDeviceCookie(response.cookies, context, deviceId);

  const timeZone = await profileTimeZone(tokens);
  if (timeZone) {
    response.cookies.set(TIME_ZONE_COOKIE, timeZone, {
      path: '/',
      sameSite: 'strict',
      secure: context.secure,
      httpOnly: true,
      maxAge: 400 * 24 * 60 * 60,
    });
  }
  return response;
}

/** The user's time zone for formatting (accounts without an employee record have no profile). */
async function profileTimeZone(tokens: TokenResponse): Promise<string | undefined> {
  if (!tokens.user.employeeId || tokens.mustChangePassword) return undefined;
  try {
    const response = await backendFetch('/api/v1/me', { accessToken: tokens.accessToken });
    if (!response.ok) return undefined;
    const me = (await response.json()) as { timeZone?: string };
    return validTimeZone(me.timeZone);
  } catch (error) {
    if (error instanceof BackendUnavailableError) return undefined;
    throw error;
  }
}
