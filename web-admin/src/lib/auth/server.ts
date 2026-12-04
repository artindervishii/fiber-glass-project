import 'server-only';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { BackendUnavailableError, backendFetch } from '@/lib/bff/backend';
import { cookieContext, readSessionCookies } from '@/lib/bff/cookies';
import { readJsonBody } from '@/lib/bff/problem';
import type { Access, Me } from './access';

export type { Access, Me } from './access';

export type ServerAccess =
  | { kind: 'ok'; access: Access }
  /** No usable session for this render (the proxy refreshes first, so this means it has ended). */
  | { kind: 'unauthenticated' }
  /** After an admin reset the account must choose a new password before anything else. */
  | { kind: 'password-change-required' }
  /** The company requires two-step sign-in for this account and it is not set up yet. */
  | { kind: 'mfa-setup-required' }
  | { kind: 'unavailable'; reference?: string };

async function sessionCookies() {
  const context = cookieContext(await headers());
  return readSessionCookies(await cookies(), context);
}

async function accessToken(): Promise<string | undefined> {
  return (await sessionCookies()).accessToken;
}

/** The backend's inactivity window for this session in minutes, for the browser's own inactivity sign-out. */
export async function getSessionIdleMinutes(): Promise<number | undefined> {
  return (await sessionCookies()).idleMinutes;
}

/** GET /me/access for the protected layout, with the access token from the request's cookies (once per request). */
export const getServerAccess = cache(async (): Promise<ServerAccess> => {
  const token = await accessToken();
  if (!token) return { kind: 'unauthenticated' };
  let response: Response;
  try {
    response = await backendFetch('/api/v1/me/access', { accessToken: token });
  } catch (error) {
    if (error instanceof BackendUnavailableError) return { kind: 'unavailable' };
    throw error;
  }
  if (response.ok) return { kind: 'ok', access: (await response.json()) as Access };
  const problem = (await readJsonBody(response)) as { code?: string; reference?: string } | undefined;
  if (response.status === 401) return { kind: 'unauthenticated' };
  if (problem?.code === 'AUTH_PASSWORD_CHANGE_REQUIRED') return { kind: 'password-change-required' };
  if (problem?.code === 'AUTH_MFA_SETUP_REQUIRED') return { kind: 'mfa-setup-required' };
  return { kind: 'unavailable', reference: problem?.reference };
});

/** GET /me for the account menu (once per request); undefined without an employee record or when unavailable. */
export const getServerProfile = cache(async (employeeId: string | undefined): Promise<Me | undefined> => {
  if (!employeeId) return undefined;
  const token = await accessToken();
  if (!token) return undefined;
  try {
    const response = await backendFetch('/api/v1/me', { accessToken: token });
    return response.ok ? ((await response.json()) as Me) : undefined;
  } catch (error) {
    if (error instanceof BackendUnavailableError) return undefined;
    throw error;
  }
});
