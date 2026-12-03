import { safeNextPath } from '@/lib/auth/routes';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The `next` query parameter, when it names a safe page other than the dashboard. */
export async function readNext(searchParams: SearchParams): Promise<string | undefined> {
  const value = (await searchParams).next;
  const next = safeNextPath(Array.isArray(value) ? value[0] : value);
  return next === '/' ? undefined : next;
}
