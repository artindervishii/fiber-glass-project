import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type Correction = components['schemas']['TimeCorrectionResponse'];
export type CorrectionStatus = Correction['status'];
export type TimeValues = components['schemas']['TimeValues'];
export type TimesheetDay = components['schemas']['TimesheetDayResponse'];
export type CorrectionSort = 'submittedAt' | 'workDate';

export const CORRECTION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;

export interface CorrectionQuery {
  status?: CorrectionStatus;
  teamId?: string;
  employeeId?: string;
  page: number;
  size: number;
  sort: { field: CorrectionSort; direction: 'asc' | 'desc' };
}

export const correctionKeys = {
  all: ['corrections'] as const,
  list: (query: CorrectionQuery) => ['corrections', 'list', query] as const,
  count: (status: CorrectionStatus, teamId: string | undefined) =>
    ['corrections', 'count', status, teamId] as const,
  queue: ['corrections', 'queue'] as const,
  one: (id: string) => ['corrections', 'one', id] as const,
  day: (employeeId: string, date: string) => ['corrections', 'day', employeeId, date] as const,
  history: (employeeId: string) => ['corrections', 'history', employeeId] as const,
};

export function useCorrections(query: CorrectionQuery) {
  return useQuery({
    queryKey: correctionKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: {
            query: {
              status: query.status,
              teamId: query.teamId,
              employeeId: query.employeeId,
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

/** How many requests have a status (the tab counters): the list's totalItems for one row. */
export function useCorrectionCount(status: CorrectionStatus, teamId: string | undefined) {
  return useQuery({
    queryKey: correctionKeys.count(status, teamId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: { query: { status, teamId, page: 0, size: 1 } },
          signal,
        }),
      ).then((page) => page.totalItems),
  });
}

/** Number of pending requests the review page steps through with Previous and Next (oldest first). */
export const QUEUE_SIZE = 100;

/** The pending requests, oldest first: the order of the review queue. */
export function usePendingQueue() {
  return useQuery({
    queryKey: correctionKeys.queue,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: { query: { status: 'PENDING', page: 0, size: QUEUE_SIZE, sort: ['submittedAt,asc'] } },
          signal,
        }),
      ),
  });
}

export function useCorrection(id: string) {
  return useQuery({
    queryKey: correctionKeys.one(id),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections/{correctionId}', {
          params: { path: { correctionId: id } },
          signal,
        }),
      ),
  });
}

/**
 * The employee's day as the timesheet shows it now (sessions, job sites, the crew's clock-out suggestion). Opening
 * it is audited by the backend. Absent for accounts without timesheets.read for the employee.
 */
export function useEmployeeDay(employeeId: string | undefined, date: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: correctionKeys.day(employeeId ?? '', date ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/timesheets/days/{date}', {
          params: { path: { employeeId: employeeId ?? '', date: date ?? '' } },
          signal,
        }),
      ),
    enabled: enabled && Boolean(employeeId && date),
    retry: false,
  });
}

/** The employee's other requests, newest first (for "Earlier requests"). */
export function useEmployeeCorrections(employeeId: string | undefined) {
  return useQuery({
    queryKey: correctionKeys.history(employeeId ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: { query: { employeeId, page: 0, size: 6, sort: ['submittedAt,desc'] } },
          signal,
        }),
      ),
    enabled: Boolean(employeeId),
  });
}

export function useDecideCorrection(id: string) {
  const client = useQueryClient();
  const settle = (decided: Correction) => {
    client.setQueryData(correctionKeys.one(id), decided);
    void client.invalidateQueries({ queryKey: correctionKeys.all });
    void client.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const approve = useMutation({
    mutationFn: (response: string | undefined) =>
      unwrap(
        api.POST('/api/v1/time-corrections/{correctionId}/approve', {
          params: { path: { correctionId: id } },
          body: response ? { response } : {},
        }),
      ),
    onSuccess: settle,
  });
  const reject = useMutation({
    mutationFn: (body: { response: string; proposal?: TimeValues }) =>
      unwrap(
        api.POST('/api/v1/time-corrections/{correctionId}/reject', {
          params: { path: { correctionId: id } },
          body,
        }),
      ),
    onSuccess: settle,
  });
  return { approve, reject };
}
