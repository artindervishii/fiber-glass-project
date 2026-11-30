import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { useCurrentUser } from '@/features/auth';
import { readUserJson, writeUserJson } from '@/offline/snapshot';
import { storeSnapshot, useOfflineStore } from '@/offline/store';
import { activeUserId, ATTENDANCE_STATUS_KEY } from '@/offline/sync';

export type AssignedJobSite = components['schemas']['AssignedJobSiteResponse'];

/** Status is shared with Hours; the week strand and the bell use the Hours and Notifications hooks. */
export const attendanceKeys = {
  status: ATTENDANCE_STATUS_KEY,
  jobSites: (userId: string | undefined) => ['attendance', 'job-sites', userId] as const,
};

const JOB_SITES_KEY = 'jobSites';

/**
 * `GET /me/attendance/status`. Each reply becomes the stored snapshot Home derives from, so the
 * screen keeps working from the last one when offline.
 */
export function useAttendanceStatusQuery() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: attendanceKeys.status,
    enabled: Boolean(user),
    staleTime: 30_000,
    queryFn: async () => {
      const userId = activeUserId();
      const requestedAtMs = Date.now();
      const status = await unwrap(api.GET('/api/v1/me/attendance/status'));
      if (userId && activeUserId() === userId) storeSnapshot(userId, status, Date.now(), requestedAtMs);
      return status;
    },
  });
}

/** Assigned job sites, kept on the phone for offline starts ("Job site from last sync"). */
export function useMyJobSites() {
  const user = useCurrentUser();
  const loadedUser = useOfflineStore((s) => s.userId);
  const userId = user?.id;
  const query = useQuery({
    queryKey: attendanceKeys.jobSites(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const sites = await unwrap(api.GET('/api/v1/me/job-sites'));
      const current = activeUserId();
      if (current && current === userId) {
        writeUserJson(current, JOB_SITES_KEY, { sites, fetchedAtMs: Date.now() });
      }
      return sites;
    },
  });
  // Read synchronously so an offline start has a site at once (fresh query data wins below).
  const cached = useMemo(
    () => (userId && loadedUser === userId ? readJobSitesCache(userId) : null),
    [userId, loadedUser],
  );
  return {
    sites: query.data ?? cached?.sites ?? [],
    fetchedAtMs: query.data ? query.dataUpdatedAt : (cached?.fetchedAtMs ?? null),
    fromCache: !query.data && Boolean(cached),
    isLoading: query.isLoading && !cached,
    refetch: query.refetch,
  };
}

export function readJobSitesCache(userId: string): { sites: AssignedJobSite[]; fetchedAtMs: number } | null {
  return readUserJson<{ sites: AssignedJobSite[]; fetchedAtMs: number }>(userId, JOB_SITES_KEY);
}
