import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { useCurrentUser } from '@/features/auth';

import type {
  SiteReportCreateRequest,
  SiteReportResponse,
  SiteReportSummaryResponse,
  SiteReportUpdateRequest,
} from './types';

const BASE = '/api/v1/me/site-reports';
const PAGE_SIZE = 20;

export const siteReportKeys = {
  all: ['siteReports'] as const,
  list: (userId: string | undefined) => ['siteReports', userId, 'list'] as const,
  day: (userId: string | undefined, jobSiteId: string | undefined, date: string) =>
    ['siteReports', userId, 'day', jobSiteId, date] as const,
  detail: (userId: string | undefined, id: string) => ['siteReports', userId, 'detail', id] as const,
  suggestions: (userId: string | undefined, jobSiteId: string | undefined) =>
    ['siteReports', userId, 'suggestions', jobSiteId] as const,
};

/** For the upload and photo requests that go through the file system (progress, image cache). */
export const reportPath = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
export const photoContentPath = (id: string, photoId: string) =>
  `${reportPath(id)}/photos/${encodeURIComponent(photoId)}/content`;

/** `GET /me/site-reports`: reports on the caller's job sites, newest first, a page at a time. */
export function useSiteReports() {
  const userId = useCurrentUser()?.id;
  return useInfiniteQuery({
    queryKey: siteReportKeys.list(userId),
    enabled: Boolean(userId),
    initialPageParam: 0,
    staleTime: 30_000,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET(BASE, { params: { query: { page: pageParam, size: PAGE_SIZE } } })),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
}

/** The report of one job site and day, or null when none was started (Home's "Today's site report"). */
export function useSiteReportForDay(jobSiteId: string | undefined, date: string, enabled = true) {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: siteReportKeys.day(userId, jobSiteId, date),
    enabled: Boolean(userId && jobSiteId) && enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<SiteReportSummaryResponse | null> => {
      const page = await unwrap(
        api.GET(BASE, { params: { query: { jobSiteId, from: date, to: date, page: 0, size: 1 } } }),
      );
      return page.items.find((item) => item.jobSite.id === jobSiteId && item.date === date) ?? null;
    },
  });
}

export function fetchSiteReport(id: string): Promise<SiteReportResponse> {
  return unwrap(api.GET(`${BASE}/{reportId}`, { params: { path: { reportId: id } } }));
}

/** `GET /me/site-reports/{id}`. */
export function useSiteReport(id: string) {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: siteReportKeys.detail(userId, id),
    enabled: Boolean(userId && id),
    staleTime: 30_000,
    queryFn: () => fetchSiteReport(id),
  });
}

/** Activities used on the job site's project, most used first (≤ 20). */
export function useActivitySuggestions(jobSiteId: string | undefined) {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: siteReportKeys.suggestions(userId, jobSiteId),
    enabled: Boolean(userId && jobSiteId),
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (
        await unwrap(
          api.GET(`${BASE}/activity-suggestions`, { params: { query: { jobSiteId: jobSiteId ?? '' } } }),
        )
      ).items,
  });
}

/** `POST /me/site-reports`: a new draft (201), or the existing report of that site and day (200). */
export function createSiteReport(body: SiteReportCreateRequest): Promise<SiteReportResponse> {
  return unwrap(api.POST(BASE, { body }));
}

/** `PUT /me/site-reports/{id}` (drafts only; `CONFLICT` on a stale version or a submitted report). */
export function updateSiteReport(id: string, body: SiteReportUpdateRequest): Promise<SiteReportResponse> {
  return unwrap(api.PUT(`${BASE}/{reportId}`, { params: { path: { reportId: id } }, body }));
}

/** `POST /me/site-reports/{id}/submit`: needs the work performed and the weather. */
export function submitSiteReport(id: string, version: number): Promise<SiteReportResponse> {
  return unwrap(
    api.POST(`${BASE}/{reportId}/submit`, { params: { path: { reportId: id } }, body: { version } }),
  );
}

/** `DELETE /me/site-reports/{id}/photos/{photoId}` (drafts only). */
export async function deleteSiteReportPhoto(id: string, photoId: string): Promise<void> {
  await unwrap(
    api.DELETE(`${BASE}/{reportId}/photos/{photoId}`, { params: { path: { reportId: id, photoId } } }),
  );
}
