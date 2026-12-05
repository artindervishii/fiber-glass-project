import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import type { SortState } from '@/lib/api/pagination';

type Schemas = components['schemas'];
export type SiteReportResponse = Schemas['SiteReportResponse'];
export type SiteReportSummaryResponse = Schemas['SiteReportSummaryResponse'];
export type SiteReportCoverageResponse = Schemas['SiteReportCoverageResponse'];
export type SiteReportCoverageDay = Schemas['SiteReportCoverageDay'];
export type SiteReportCrewMember = Schemas['SiteReportCrewMember'];
export type SiteReportPhotoResponse = Schemas['SiteReportPhotoResponse'];
export type SiteReportQuantity = Schemas['SiteReportQuantity'];
export type SiteReportWeather = Schemas['SiteReportWeather'];
export type SiteReportStatus = SiteReportResponse['status'];
export type WeatherCondition = SiteReportWeather['condition'];
export type QuantityUnit = SiteReportQuantity['unit'];

/* The site report calls of the dashboard (`sitereports.read`, reopening with `sitereports.manage`). */

export type SiteReportSort = 'date';
export const SITE_REPORT_STATUSES: readonly SiteReportStatus[] = ['DRAFT', 'SUBMITTED'];
/** Projects and job sites a filter lists at most (one request each). */
const LOOKUP_SIZE = 200;

export interface SiteReportQuery {
  projectId?: string;
  jobSiteId?: string;
  from?: string;
  to?: string;
  status?: SiteReportStatus;
  hasObstructions?: boolean;
  hasIncidents?: boolean;
  q?: string;
  page: number;
  size: number;
  sort: SortState<SiteReportSort>;
}

export const siteReportKeys = {
  all: ['site-reports'] as const,
  list: (query: SiteReportQuery) => ['site-reports', 'list', query] as const,
  coverage: (from: string, to: string, projectId: string | undefined) =>
    ['site-reports', 'coverage', from, to, projectId ?? ''] as const,
  one: (id: string) => ['site-reports', 'one', id] as const,
  projects: ['site-reports', 'lookup', 'projects'] as const,
  jobSites: (projectId: string | undefined) =>
    ['site-reports', 'lookup', 'job-sites', projectId ?? ''] as const,
};

/** Pages of this section; a report page is below the list. */
export const siteReportRoutes = {
  list: (filters: { status?: SiteReportStatus } = {}) =>
    (filters.status ? `/site-reports?status=${filters.status}` : '/site-reports') as Route,
  /** Coverage of the week starting on `week` (a Monday); this week without it. */
  coverage: (week?: string) =>
    `/site-reports?view=coverage${week ? `&week=${encodeURIComponent(week)}` : ''}` as Route,
  report: (reportId: string) => `/site-reports/${encodeURIComponent(reportId)}` as Route,
};

/** Backend paths of a report's files, fetched through the dashboard server only. */
export const siteReportFiles = {
  pdf: (reportId: string) => `/api/v1/site-reports/${encodeURIComponent(reportId)}/pdf`,
  photo: (reportId: string, photoId: string) =>
    `/api/v1/site-reports/${encodeURIComponent(reportId)}/photos/${encodeURIComponent(photoId)}/content`,
};

export function useSiteReports(query: SiteReportQuery) {
  return useQuery({
    queryKey: siteReportKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/site-reports', {
          params: {
            query: {
              projectId: query.projectId,
              jobSiteId: query.jobSiteId,
              from: query.from,
              to: query.to,
              status: query.status,
              hasObstructions: query.hasObstructions || undefined,
              hasIncidents: query.hasIncidents || undefined,
              q: query.q || undefined,
              page: query.page,
              size: query.size,
              sort: [`${query.sort.field},${query.sort.direction}`],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** Job sites that had crew or a report between two days (at most 31), with each day's state. */
export function useSiteReportCoverage(from: string, to: string, projectId: string | undefined) {
  return useQuery({
    queryKey: siteReportKeys.coverage(from, to, projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/site-reports/coverage', {
          params: { query: { from, to, projectId } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useSiteReport(id: string) {
  return useQuery({
    queryKey: siteReportKeys.one(id),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/site-reports/{reportId}', { params: { path: { reportId: id } }, signal })),
  });
}

/** Sends a submitted report back to draft (`sitereports.manage`); CONFLICT when it changed in the meantime. */
export function useReopenSiteReport(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (version: number) =>
      unwrap(
        api.POST('/api/v1/site-reports/{reportId}/reopen', {
          params: { path: { reportId: id } },
          body: { version },
        }),
      ),
    onSuccess: (report: SiteReportResponse) => queryClient.setQueryData(siteReportKeys.one(id), report),
    onSettled: () => queryClient.invalidateQueries({ queryKey: siteReportKeys.all }),
  });
}

/** Projects for the filters, by name (archived ones too: their reports stay readable). */
export function useProjectOptions() {
  return useQuery({
    queryKey: siteReportKeys.projects,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/projects', {
          params: { query: { page: 0, size: LOOKUP_SIZE, sort: ['name,asc'] } },
          signal,
        }),
      ),
    staleTime: 5 * 60_000,
  });
}

/** Job sites for the filter, of one project or of all, by name (inactive ones too). */
export function useJobSiteOptions(projectId: string | undefined) {
  return useQuery({
    queryKey: siteReportKeys.jobSites(projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/job-sites', {
          params: { query: { projectId, page: 0, size: LOOKUP_SIZE, sort: ['name,asc'] } },
          signal,
        }),
      ),
    staleTime: 5 * 60_000,
  });
}
