import 'server-only';
import { cookies, headers } from 'next/headers';
import type { components } from '@/api/schema';
import { BackendUnavailableError, backendFetch } from '@/lib/bff/backend';
import { cookieContext, readSessionCookies } from '@/lib/bff/cookies';
import { readJsonBody } from '@/lib/bff/problem';

export type Access = components['schemas']['AccessResponse'];
export type Me = components['schemas']['MeResponse'];

export type ServerAccess =
  | { kind: 'ok'; access: Access }
  /** No usable session for this render (the proxy refreshes first, so this means it has ended). */
  | { kind: 'unauthenticated' }
  /** After an admin reset the account must choose a new password before anything else. */
  | { kind: 'password-change-required' }
  | { kind: 'unavailable'; reference?: string };

async function accessToken(): Promise<string | undefined> {
  const context = cookieContext(await headers());
  return readSessionCookies(await cookies(), context).accessToken;
}

/** GET /me/access for the protected layout, with the access token from the request's cookies. */
export async function getServerAccess(): Promise<ServerAccess> {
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
  return { kind: 'unavailable', reference: problem?.reference };
}

/** GET /me for the account menu; undefined for accounts without an employee record or when unavailable. */
export async function getServerProfile(employeeId: string | undefined): Promise<Me | undefined> {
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
}
