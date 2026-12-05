import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api, unwrap, type components } from '@/api';
import { useCurrentUser } from '@/features/auth';
import { readUserJson, writeUserJson } from '@/offline/snapshot';
import { activeUserId } from '@/offline/sync';

type AccessResponse = components['schemas']['AccessResponse'];

/** Daily site reports: writing them in the app (supervisors). */
export const SITE_REPORTS_WRITE = 'sitereports.write';

const ACCESS_CACHE_KEY = 'access.permissions';

export const accessKeys = {
  mine: (userId: string | undefined) => ['access', userId] as const,
};

/**
 * `GET /me/access`, only to show or hide the site report entries: the server checks every request itself.
 * The permission codes are kept per user on the phone, so the entries stay put offline.
 */
export function useMyPermissions(): ReadonlySet<string> {
  const userId = useCurrentUser()?.id;
  const cached = useMemo(() => (userId ? readUserJson<string[]>(userId, ACCESS_CACHE_KEY) : null), [userId]);
  const query = useQuery({
    queryKey: accessKeys.mine(userId),
    enabled: Boolean(userId),
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const access: AccessResponse = await unwrap(api.GET('/api/v1/me/access'));
      const codes = access.permissions.map((permission) => permission.code);
      const current = activeUserId();
      if (current && current === userId) writeUserJson(current, ACCESS_CACHE_KEY, codes);
      return codes;
    },
  });
  const codes = query.data ?? cached;
  return useMemo(() => new Set(codes ?? []), [codes]);
}

export function useCanWriteSiteReports(): boolean {
  return useMyPermissions().has(SITE_REPORTS_WRITE);
}
