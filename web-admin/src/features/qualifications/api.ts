'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import type { SortState } from '@/lib/api/pagination';

type Schemas = components['schemas'];
export type Qualification = Schemas['QualificationResponse'];
export type QualificationRequest = Schemas['QualificationRequest'];
export type QualificationStatus = Qualification['status'];
export type QualificationType = Schemas['QualificationTypeResponse'];
export type QualificationTypeRequest = Schemas['QualificationTypeRequest'];
export type QualificationSummaryResponse = Schemas['QualificationSummaryResponse'];
export type QualificationMatrixResponse = Schemas['QualificationMatrixResponse'];
export type QualificationMatrixRow = Schemas['QualificationMatrixRow'];
export type QualificationMatrixCell = Schemas['QualificationMatrixCell'];

export const QUALIFICATION_STATUSES: readonly QualificationStatus[] = ['VALID', 'EXPIRING_SOON', 'EXPIRED'];
export const QUALIFICATION_SORT_FIELDS = ['expiresOn', 'employee', 'type'] as const;
export type QualificationSort = (typeof QUALIFICATION_SORT_FIELDS)[number];
export const DEFAULT_QUALIFICATION_SORT: SortState<QualificationSort> = {
  field: 'expiresOn',
  direction: 'asc',
};

export interface QualificationQuery {
  teamId?: string;
  typeId?: string;
  status?: QualificationStatus;
  q?: string;
  page: number;
  size: number;
  sort: SortState<QualificationSort>;
}

export interface MatrixQuery {
  teamId?: string;
  q?: string;
  allTypes: boolean;
  page: number;
  size: number;
}

export const qualificationKeys = {
  all: ['qualifications'] as const,
  types: (includeInactive: boolean) => ['qualifications', 'types', includeInactive] as const,
  list: (query: QualificationQuery) => ['qualifications', 'list', query] as const,
  summary: (teamId: string | undefined) => ['qualifications', 'summary', teamId ?? null] as const,
  matrix: (query: MatrixQuery) => ['qualifications', 'matrix', query] as const,
  employee: (employeeId: string) => ['qualifications', 'employee', employeeId] as const,
};

/** The list filters as the export and list endpoints take them. */
export function listParams(query: Omit<QualificationQuery, 'page' | 'size' | 'sort'>) {
  return {
    ...(query.teamId ? { teamId: query.teamId } : {}),
    ...(query.typeId ? { typeId: query.typeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.q ? { q: query.q } : {}),
  };
}

/** Qualification types by name; inactive ones only where they are managed or still on a record. */
export function useQualificationTypes(includeInactive = false, enabled = true) {
  return useQuery({
    queryKey: qualificationKeys.types(includeInactive),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/qualification-types', { params: { query: { includeInactive } }, signal })),
    staleTime: 60_000,
    enabled,
  });
}

export function useQualifications(query: QualificationQuery, enabled = true) {
  return useQuery({
    queryKey: qualificationKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/qualifications', {
          params: {
            query: {
              ...listParams(query),
              page: query.page,
              size: query.size,
              sort: [`${query.sort.field},${query.sort.direction}`],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useQualificationSummary(teamId: string | undefined) {
  return useQuery({
    queryKey: qualificationKeys.summary(teamId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/qualifications/summary', {
          params: { query: teamId ? { teamId } : {} },
          signal,
        }),
      ),
  });
}

export function useQualificationMatrix(query: MatrixQuery) {
  return useQuery({
    queryKey: qualificationKeys.matrix(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/qualifications/matrix', {
          params: {
            query: {
              ...(query.teamId ? { teamId: query.teamId } : {}),
              ...(query.q ? { q: query.q } : {}),
              ...(query.allTypes ? { allTypes: true } : {}),
              page: query.page,
              size: query.size,
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** One employee's qualifications (the profile tab, and a record opened from the matrix). */
export function useEmployeeQualifications(employeeId: string | undefined) {
  return useQuery({
    queryKey: qualificationKeys.employee(employeeId ?? ''),
    queryFn: async ({ signal }) => {
      const result = await unwrap(
        api.GET('/api/v1/employees/{employeeId}/qualifications', {
          params: { path: { employeeId: employeeId ?? '' } },
          signal,
        }),
      );
      return result.items;
    },
    enabled: Boolean(employeeId),
  });
}

export type SaveQualification =
  | { kind: 'create'; employeeId: string; body: QualificationRequest }
  | { kind: 'update'; id: string; body: QualificationRequest };

export function useSaveQualification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveQualification) =>
      save.kind === 'create'
        ? unwrap(
            api.POST('/api/v1/employees/{employeeId}/qualifications', {
              params: { path: { employeeId: save.employeeId } },
              body: save.body,
            }),
          )
        : unwrap(
            api.PUT('/api/v1/qualifications/{qualificationId}', {
              params: { path: { qualificationId: save.id } },
              body: save.body,
            }),
          ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qualificationKeys.all }),
  });
}

export function useDeleteQualification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/api/v1/qualifications/{qualificationId}', { params: { path: { qualificationId: id } } }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qualificationKeys.all }),
  });
}

export type SaveQualificationType =
  | { kind: 'create'; body: QualificationTypeRequest }
  | { kind: 'update'; id: string; body: QualificationTypeRequest };

export function useSaveQualificationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveQualificationType) =>
      save.kind === 'create'
        ? unwrap(api.POST('/api/v1/qualification-types', { body: save.body }))
        : unwrap(
            api.PUT('/api/v1/qualification-types/{typeId}', {
              params: { path: { typeId: save.id } },
              body: save.body,
            }),
          ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qualificationKeys.all }),
  });
}

export function useDeleteQualificationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE('/api/v1/qualification-types/{typeId}', { params: { path: { typeId: id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qualificationKeys.all }),
  });
}

/** The export endpoint's path for the current filters (downloaded through the dashboard server). */
export function exportPath(
  format: 'CSV' | 'XLSX',
  filters: Omit<QualificationQuery, 'page' | 'size' | 'sort'>,
): string {
  const params = new URLSearchParams({ format, ...listParams(filters) });
  return `/api/v1/qualifications/export?${params.toString()}`;
}

/** Types offered for a record: the active ones, plus the record's own type when it has been deactivated since. */
export function typeChoices(
  types: readonly QualificationType[],
  current: Qualification['type'] | undefined,
): Pick<QualificationType, 'id' | 'name' | 'defaultValidityMonths' | 'active'>[] {
  const active = types.filter((type) => type.active);
  if (!current || active.some((type) => type.id === current.id)) return active;
  const stored = types.find((type) => type.id === current.id);
  return [...active, stored ?? { id: current.id, name: current.name, active: false }];
}
