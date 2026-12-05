import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useCurrentUser } from '@/features/auth';
import { http } from '@/features/qualifications/http';

import type {
  SiteReportCreateRequest,
  SiteReportPage,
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
    queryFn: ({ pageParam }) => http.get<SiteReportPage>(BASE, { page: pageParam, size: PAGE_SIZE }),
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
      const page = await http.get<SiteReportPage>(BASE, {
        jobSiteId,
        from: date,
        to: date,
        page: 0,
        size: 1,
      });
      return page.items.find((item) => item.jobSite.id === jobSiteId && item.date === date) ?? null;
    },
  });
}

export function fetchSiteReport(id: string): Promise<SiteReportResponse> {
  return http.get<SiteReportResponse>(reportPath(id));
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
      (await http.get<{ items: string[] }>(`${BASE}/activity-suggestions`, { jobSiteId })).items,
  });
}

/** `POST /me/site-reports`: a new draft (201), or the existing report of that site and day (200). */
export function createSiteReport(request: SiteReportCreateRequest): Promise<SiteReportResponse> {
  return http.post<SiteReportResponse>(BASE, request);
}

/** `PUT /me/site-reports/{id}` (drafts only; `CONFLICT` on a stale version or a submitted report). */
export function updateSiteReport(id: string, request: SiteReportUpdateRequest): Promise<SiteReportResponse> {
  return http.put<SiteReportResponse>(reportPath(id), request);
}

/** `POST /me/site-reports/{id}/submit`: needs the work performed and the weather. */
export function submitSiteReport(id: string, version: number): Promise<SiteReportResponse> {
  return http.post<SiteReportResponse>(`${reportPath(id)}/submit`, { version });
}

/** `DELETE /me/site-reports/{id}/photos/{photoId}` (drafts only). */
export function deleteSiteReportPhoto(id: string, photoId: string): Promise<void> {
  return http.delete(`${reportPath(id)}/photos/${encodeURIComponent(photoId)}`);
}
