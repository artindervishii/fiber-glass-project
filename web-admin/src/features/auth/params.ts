import { safeNextPath } from '@/lib/auth/routes';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The `next` query parameter, when it names a safe page other than the dashboard. */
export async function readNext(searchParams: SearchParams): Promise<string | undefined> {
  const value = (await searchParams).next;
  const next = safeNextPath(Array.isArray(value) ? value[0] : value);
  return next === '/' ? undefined : next;
}

/** `idle`: the inactivity window after which the browser signed the session out, in minutes. */
export async function readIdleMinutes(searchParams: SearchParams): Promise<number | undefined> {
  const value = (await searchParams).idle;
  const raw = Array.isArray(value) ? value[0] : value;
  const minutes = raw && /^\d{1,4}$/.test(raw) ? Number(raw) : 0;
  return minutes > 0 ? minutes : undefined;
}
