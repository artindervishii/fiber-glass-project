import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { employeeKeys } from '@/features/employees/api';
import { api, unwrap } from '@/lib/api/client';

export type LeaveRequest = components['schemas']['LeaveRequestResponse'];
export type LeaveStatus = LeaveRequest['status'];
export type LeaveType = LeaveRequest['type'];
export type LeaveDocument = components['schemas']['DocumentResponse'];
export type LeaveBalance = components['schemas']['LeaveBalanceResponse'];
export type LeaveBalanceRow = components['schemas']['LeaveBalanceRow'];
export type BalanceAdjustment = components['schemas']['LeaveBalanceAdjustmentResponse'];
export type LeaveCalendar = components['schemas']['LeaveCalendarResponse'];
export type LeaveCalendarEntry = components['schemas']['LeaveCalendarEntry'];
export type LeaveCalendarDay = components['schemas']['LeaveCalendarDay'];
export type DashboardOverview = components['schemas']['DashboardOverviewResponse'];
export type LeaveSort = 'submittedAt' | 'startDate';
export type BalanceSort = 'lastName' | 'employeeNumber';

export const LEAVE_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export const LEAVE_TYPES = ['ANNUAL', 'SICK', 'UNPAID', 'OTHER'] as const;

/** The longest period one leave-calendar call covers (the backend refuses more). */
export const CALENDAR_MAX_DAYS = 62;

export interface LeaveQuery {
  status?: LeaveStatus;
  type?: LeaveType;
  teamId?: string;
  employeeId?: string;
  from?: string;
  to?: string;
  page: number;
  size: number;
  sort: { field: LeaveSort; direction: 'asc' | 'desc' };
}

export interface BalanceQuery {
  year: number;
  teamId?: string;
  search?: string;
  page: number;
  size: number;
  sort: { field: BalanceSort; direction: 'asc' | 'desc' };
}

export interface CalendarQuery {
  from: string;
  to: string;
  teamId?: string;
  search?: string;
  page: number;
  size: number;
}

export const leaveKeys = {
  all: ['leave'] as const,
  list: (query: LeaveQuery) => ['leave', 'list', query] as const,
  count: (status: LeaveStatus, teamId: string | undefined) => ['leave', 'count', status, teamId] as const,
  queue: ['leave', 'queue'] as const,
  one: (id: string) => ['leave', 'one', id] as const,
  balance: (employeeId: string, year: number) => ['leave', 'balance', employeeId, year] as const,
  adjustments: (employeeId: string, year: number) => ['leave', 'adjustments', employeeId, year] as const,
  balances: (query: BalanceQuery) => ['leave', 'balances', query] as const,
  calendar: (query: CalendarQuery) => ['leave', 'calendar', query] as const,
};

/** The dashboard counts, under the same key as the start page so both share one request. */
export const overviewKey = ['dashboard', 'overview', { teamId: null }] as const;

export function useLeaveRequests(query: LeaveQuery) {
  return useQuery({
    queryKey: leaveKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: {
            query: {
              status: query.status,
              type: query.type,
              teamId: query.teamId,
              employeeId: query.employeeId,
              from: query.from,
              to: query.to,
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
export function useLeaveCount(status: LeaveStatus, teamId: string | undefined) {
  return useQuery({
    queryKey: leaveKeys.count(status, teamId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: { query: { status, teamId, page: 0, size: 1 } },
          signal,
        }),
      ).then((page) => page.totalItems),
  });
}

/** Number of pending requests the detail page steps through with Previous and Next (oldest first). */
export const QUEUE_SIZE = 100;

export function usePendingLeaveQueue() {
  return useQuery({
    queryKey: leaveKeys.queue,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: { query: { status: 'PENDING', page: 0, size: QUEUE_SIZE, sort: ['submittedAt,asc'] } },
          signal,
        }),
      ),
  });
}

/** Name of the employee a shared link or reload filters the requests by, for the filter chip. */
export function useEmployeeName(employeeId: string | undefined) {
  return useQuery({
    queryKey: employeeKeys.detail(employeeId ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}', {
          params: { path: { employeeId: employeeId ?? '' } },
          signal,
        }),
      ),
    select: (employee) => employee.displayName,
    enabled: Boolean(employeeId),
  });
}

export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: leaveKeys.one(id),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests/{leaveRequestId}', {
          params: { path: { leaveRequestId: id } },
          signal,
        }),
      ),
  });
}

/** Leave counts for the tiles (away today, next seven days); absent without leave.read. */
export function useOverview(enabled: boolean) {
  return useQuery({
    queryKey: overviewKey,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/dashboard/overview', { params: { query: {} }, signal })),
    enabled,
    retry: false,
  });
}

export function useEmployeeBalance(employeeId: string | undefined, year: number, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.balance(employeeId ?? '', year),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/leave-balances/{year}', {
          params: { path: { employeeId: employeeId ?? '', year } },
          signal,
        }),
      ),
    enabled: enabled && Boolean(employeeId),
    retry: false,
  });
}

export function useBalanceAdjustments(employeeId: string | undefined, year: number, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.adjustments(employeeId ?? '', year),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/leave-balances/{year}/adjustments', {
          params: { path: { employeeId: employeeId ?? '', year } },
          signal,
        }),
      ),
    enabled: enabled && Boolean(employeeId),
  });
}

export function useLeaveBalances(query: BalanceQuery) {
  return useQuery({
    queryKey: leaveKeys.balances(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-balances', {
          params: {
            query: {
              year: query.year,
              teamId: query.teamId,
              search: query.search || undefined,
              page: query.page,
              size: query.size,
              sort:
                query.sort.field === 'lastName'
                  ? [`lastName,${query.sort.direction}`, `firstName,${query.sort.direction}`]
                  : [`employeeNumber,${query.sort.direction}`],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useLeaveCalendar(query: CalendarQuery, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.calendar(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-calendar', {
          params: {
            query: {
              from: query.from,
              to: query.to,
              teamId: query.teamId,
              search: query.search || undefined,
              page: query.page,
              size: query.size,
              sort: ['lastName,asc', 'firstName,asc'],
            },
          },
          signal,
        }),
      ),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useDecideLeave(id: string) {
  const client = useQueryClient();
  const settle = (decided: LeaveRequest) => {
    client.setQueryData(leaveKeys.one(id), decided);
    void client.invalidateQueries({ queryKey: leaveKeys.all });
    void client.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const approve = useMutation({
    mutationFn: (response: string | undefined) =>
      unwrap(
        api.POST('/api/v1/leave-requests/{leaveRequestId}/approve', {
          params: { path: { leaveRequestId: id } },
          body: response ? { response } : {},
        }),
      ),
    onSuccess: settle,
  });
  const reject = useMutation({
    mutationFn: (response: string) =>
      unwrap(
        api.POST('/api/v1/leave-requests/{leaveRequestId}/reject', {
          params: { path: { leaveRequestId: id } },
          body: { response },
        }),
      ),
    onSuccess: settle,
  });
  return { approve, reject };
}

export interface AdjustmentInput {
  days: number;
  reason: string;
  version: number;
}

export function useAdjustBalance(employeeId: string, year: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AdjustmentInput) =>
      unwrap(
        api.POST('/api/v1/employees/{employeeId}/leave-balances/{year}/adjustments', {
          params: { path: { employeeId, year } },
          body: input,
        }),
      ),
    onSuccess: (balance) => {
      client.setQueryData(leaveKeys.balance(employeeId, year), balance);
      void client.invalidateQueries({ queryKey: leaveKeys.all });
    },
  });
}
