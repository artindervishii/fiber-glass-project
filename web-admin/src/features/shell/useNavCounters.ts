'use client';

import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import { useAccess } from '@/lib/auth/AccessProvider';
import { type DashboardOverview, needsNavCounters } from './navigation';

/** Same key as the dashboard page's company-wide overview, so both share one request. */
export const dashboardOverviewKey = ['dashboard', 'overview', { teamId: null }] as const;

const REFRESH_MS = 60_000;

/** Waiting decisions for the sidebar counters; undefined until loaded or without approval permissions. */
export function useNavCounters(): DashboardOverview | undefined {
  const access = useAccess();
  const { data } = useQuery({
    queryKey: dashboardOverviewKey,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/dashboard/overview', { signal })),
    enabled: needsNavCounters(access),
    refetchInterval: REFRESH_MS,
  });
  return data;
}
