'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { useLanguage } from '@/i18n/useLanguage';
import { api, unwrap } from '@/lib/api/client';

export type ReportDefinition = components['schemas']['ReportDefinitionResponse'];
export type ReportKey = ReportDefinition['key'];
export type ReportFormat = ReportDefinition['formats'][number];
export type ReportColumn = components['schemas']['ReportColumn'];
export type ReportParameterDefinition = components['schemas']['ReportParameterDefinition'];
export type ReportParameters = components['schemas']['ReportParameters'];
export type ReportApproval = NonNullable<ReportParameters['approval']>;
export type ApprovalWeeks = components['schemas']['ReportApprovalWeeks'];
export type ApprovalWeek = components['schemas']['ReportApprovalWeek'];
export type ReportPreview = components['schemas']['ReportPreviewResponse'];
export type ReportSummary = components['schemas']['ReportSummary'];
export type ReportExport = components['schemas']['ReportExportResponse'];
export type ExportStatus = ReportExport['status'];
export type ExportRequest = components['schemas']['ReportExportRequest'];
export type ReportSchedule = components['schemas']['ReportScheduleResponse'];
export type ScheduleRequest = components['schemas']['ReportScheduleRequest'];
export type ScheduleFrequency = ScheduleRequest['frequency'];
export type SchedulePeriod = NonNullable<ScheduleRequest['period']>;
export type Weekday = NonNullable<ScheduleRequest['dayOfWeek']>;
export type ReportTemplate = components['schemas']['ReportTemplateResponse'];
export type TemplateRequest = components['schemas']['ReportTemplateRequest'];

/** An export the backend is still working on: poll it. */
export function isRunning(status: ExportStatus): boolean {
  return status === 'QUEUED' || status === 'RUNNING';
}

export const POLL_MS = 1500;
export const HISTORY_PAGE_SIZE = 20;

export const reportKeys = {
  all: ['reports'] as const,
  definitions: ['reports', 'definitions'] as const,
  preview: (body: components['schemas']['ReportPreviewRequest']) => ['reports', 'preview', body] as const,
  approvalWeeks: (body: components['schemas']['ReportApprovalWeeksRequest']) =>
    ['reports', 'approval-weeks', body] as const,
  exports: ['reports', 'exports'] as const,
  exportList: (query: ExportQuery) => ['reports', 'exports', 'list', query] as const,
  exportCount: ['reports', 'exports', 'count'] as const,
  export: (id: string) => ['reports', 'exports', 'one', id] as const,
  schedules: ['reports', 'schedules'] as const,
  scheduleList: (page: number, size: number) => ['reports', 'schedules', 'list', page, size] as const,
  templates: ['reports', 'templates'] as const,
  template: (id: string) => ['reports', 'templates', 'one', id] as const,
};

/** The reports the account may run, in catalog order. */
export function useDefinitions() {
  return useQuery({
    queryKey: reportKeys.definitions,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/reports/definitions', { signal })),
    staleTime: 60_000,
  });
}

/** The first rows and the whole report's totals, exactly as the file will hold them. */
export function usePreview(body: components['schemas']['ReportPreviewRequest'] | undefined) {
  return useQuery({
    queryKey: reportKeys.preview(body ?? { report: 'TIMESHEET_SUMMARY', parameters: {} }),
    queryFn: ({ signal }) =>
      unwrap(api.POST('/api/v1/reports/preview', { body: body as NonNullable<typeof body>, signal })),
    enabled: body !== undefined,
    retry: false,
  });
}

/** The weeks of the period and whether the approval option includes them (two reports only). */
export function useApprovalWeeks(body: components['schemas']['ReportApprovalWeeksRequest'] | undefined) {
  return useQuery({
    queryKey: reportKeys.approvalWeeks(body ?? { report: 'MONTHLY_TIMESHEETS', parameters: {} }),
    queryFn: ({ signal }) =>
      unwrap(api.POST('/api/v1/reports/approval-weeks', { body: body as NonNullable<typeof body>, signal })),
    enabled: body !== undefined,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export interface ExportQuery {
  report?: ReportKey;
  search?: string;
  page: number;
  size: number;
}

/** My export history, newest first; polls while one of the shown exports is still being written. */
export function useExports(query: ExportQuery) {
  return useQuery({
    queryKey: reportKeys.exportList(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/reports/exports', {
          params: {
            query: {
              report: query.report,
              search: query.search || undefined,
              page: query.page,
              size: query.size,
              sort: ['createdAt,desc'],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: (state) =>
      state.state.data?.items.some((item) => isRunning(item.status)) ? POLL_MS : false,
  });
}

/** How many exports the history holds (the tab counter). */
export function useExportCount() {
  return useQuery({
    queryKey: reportKeys.exportCount,
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/reports/exports', { params: { query: { page: 0, size: 1 } }, signal })),
    select: (page) => page.totalItems,
  });
}

/** One export, polled until the backend has finished it. */
export function useExport(id: string | undefined) {
  return useQuery({
    queryKey: reportKeys.export(id ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/reports/exports/{exportId}', {
          params: { path: { exportId: id ?? '' } },
          signal,
        }),
      ),
    enabled: Boolean(id),
    refetchInterval: (state) => (state.state.data && isRunning(state.state.data.status) ? POLL_MS : false),
  });
}

/** Starts an export whose file is written in the language the dashboard shows right now. */
export function useStartExport() {
  const client = useQueryClient();
  const language = useLanguage();
  return useMutation({
    mutationFn: (body: ExportRequest) =>
      unwrap(api.POST('/api/v1/reports/exports', { body: { ...body, language } })),
    onSuccess: (started) => {
      client.setQueryData(reportKeys.export(started.id), started);
      void client.invalidateQueries({ queryKey: reportKeys.exports });
      void client.invalidateQueries({ queryKey: reportKeys.definitions });
    },
  });
}

export function useCancelExport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.POST('/api/v1/reports/exports/{exportId}/cancel', { params: { path: { exportId: id } } })),
    onSuccess: (cancelled) => {
      client.setQueryData(reportKeys.export(cancelled.id), cancelled);
      void client.invalidateQueries({ queryKey: reportKeys.exports });
    },
  });
}

export function useDeleteExport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE('/api/v1/reports/exports/{exportId}', { params: { path: { exportId: id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: reportKeys.exports }),
  });
}

/** The backend path of an export's file; the browser fetches it through the dashboard server. */
export function exportFilePath(id: string): string {
  return `/api/v1/reports/exports/${encodeURIComponent(id)}/file`;
}

/** My scheduled exports, by name. */
export function useSchedules(page: number, size: number) {
  return useQuery({
    queryKey: reportKeys.scheduleList(page, size),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/reports/schedules', {
          params: { query: { page, size, sort: ['name,asc'] } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** How many scheduled exports I have (the tab counter). */
export function useScheduleCount() {
  return useQuery({
    queryKey: [...reportKeys.schedules, 'count'],
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/reports/schedules', { params: { query: { page: 0, size: 1 } }, signal })),
    select: (page) => page.totalItems,
  });
}

export type SaveSchedule =
  { kind: 'create'; body: ScheduleRequest } | { kind: 'update'; id: string; body: ScheduleRequest };

export function useSaveSchedule() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveSchedule) =>
      save.kind === 'create'
        ? unwrap(api.POST('/api/v1/reports/schedules', { body: save.body }))
        : unwrap(
            api.PUT('/api/v1/reports/schedules/{scheduleId}', {
              params: { path: { scheduleId: save.id } },
              body: save.body,
            }),
          ),
    onSettled: () => client.invalidateQueries({ queryKey: reportKeys.schedules }),
  });
}

export function useDeleteSchedule() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE('/api/v1/reports/schedules/{scheduleId}', { params: { path: { scheduleId: id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: reportKeys.schedules }),
  });
}

/** My report templates, by name (only those of reports I may run now). */
export function useTemplates() {
  return useQuery({
    queryKey: reportKeys.templates,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/reports/templates', {
          params: { query: { page: 0, size: 100, sort: ['name,asc'] } },
          signal,
        }),
      ),
  });
}

export function useTemplate(id: string | undefined) {
  return useQuery({
    queryKey: reportKeys.template(id ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/reports/templates/{templateId}', {
          params: { path: { templateId: id ?? '' } },
          signal,
        }),
      ),
    enabled: Boolean(id),
  });
}

export type SaveTemplate =
  { kind: 'create'; body: TemplateRequest } | { kind: 'update'; id: string; body: TemplateRequest };

export function useSaveTemplate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveTemplate) =>
      save.kind === 'create'
        ? unwrap(api.POST('/api/v1/reports/templates', { body: save.body }))
        : unwrap(
            api.PUT('/api/v1/reports/templates/{templateId}', {
              params: { path: { templateId: save.id } },
              body: save.body,
            }),
          ),
    onSuccess: (saved) => {
      client.setQueryData(reportKeys.template(saved.id), saved);
      void client.invalidateQueries({ queryKey: reportKeys.templates, exact: true });
    },
  });
}

export function useDeleteTemplate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE('/api/v1/reports/templates/{templateId}', { params: { path: { templateId: id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: reportKeys.templates, exact: true }),
  });
}

/** One employee's name for a chosen employee filter (the address carries only the id). */
export function useEmployeeName(id: string | undefined) {
  return useQuery({
    queryKey: ['reports', 'employee', id ?? ''],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}', { params: { path: { employeeId: id ?? '' } }, signal }),
      ),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
    select: (employee) => ({
      id: employee.id,
      name: employee.displayName,
      employeeNumber: employee.employeeNumber,
    }),
  });
}

/** Projects for the project filter, by name. */
export function useProjectChoices(enabled: boolean) {
  return useQuery({
    queryKey: ['reports', 'projects'],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/projects', {
          params: { query: { page: 0, size: 200, sort: ['name,asc'] } },
          signal,
        }),
      ),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Employees whose name, number or email matches, active or not (reports cover former staff too). */
export function useEmployeeSearch(search: string) {
  return useQuery({
    queryKey: ['reports', 'employee-search', search],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { search, page: 0, size: 8, sort: ['lastName,asc'] } },
          signal,
        }),
      ),
    enabled: search.length >= 2,
  });
}
