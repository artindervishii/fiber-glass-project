import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { timesheetKeys } from '@/features/hours/api';

import type { CreateLeaveRequest, LeaveRequest, LeaveType } from './types';

const OVERVIEW_SIZE = 50;
const HISTORY_PAGE_SIZE = 20;

export const leaveKeys = {
  all: ['leave'] as const,
  balance: (year: number) => ['leave', 'balance', year] as const,
  overview: ['leave', 'requests', 'overview'] as const,
  history: ['leave', 'requests', 'history'] as const,
  request: (id: string) => ['leave', 'request', id] as const,
  preview: (type: LeaveType, startDate: string, endDate: string) =>
    ['leave', 'preview', type, startDate, endDate] as const,
};

/** `GET /me/leave/balance?year=`. */
export function useLeaveBalance(year: number) {
  return useQuery({
    queryKey: leaveKeys.balance(year),
    queryFn: () => unwrap(api.GET('/api/v1/me/leave/balance', { params: { query: { year } } })),
  });
}

/** Most recent requests (newest start first) for the overview's Upcoming and History lists. */
export function useLeaveOverviewRequests() {
  return useQuery({
    queryKey: leaveKeys.overview,
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/leave-requests', {
          params: { query: { page: 0, size: OVERVIEW_SIZE, sort: ['startDate,desc'] } },
        }),
      ),
  });
}

/** Every request, page by page ("See all"). */
export function useLeaveHistory() {
  return useInfiniteQuery({
    queryKey: leaveKeys.history,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/me/leave-requests', {
          params: { query: { page: pageParam, size: HISTORY_PAGE_SIZE, sort: ['startDate,desc'] } },
        }),
      ),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
}

/** `GET /me/leave-requests/{id}`. */
export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: leaveKeys.request(id),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/leave-requests/{leaveRequestId}', { params: { path: { leaveRequestId: id } } }),
      ),
  });
}

/**
 * `POST /me/leave-requests/preview`: working days, excluded dates, balance after and shortfall for the
 * chosen range. Idempotent, so it is cached like a query.
 */
export function useLeavePreview(input: {
  type: LeaveType;
  startDate: string | null;
  endDate: string | null;
}) {
  const { type, startDate, endDate } = input;
  return useQuery({
    queryKey: leaveKeys.preview(type, startDate ?? '', endDate ?? ''),
    queryFn: () =>
      unwrap(
        api.POST('/api/v1/me/leave-requests/preview', {
          body: { type, startDate: startDate as string, endDate: endDate as string },
        }),
      ),
    enabled: Boolean(startDate && endDate && startDate <= endDate),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** After any change to requests: lists, balances and the hours views (leave days) refresh. */
function useLeaveInvalidation() {
  const client = useQueryClient();
  return (request: LeaveRequest) => {
    client.setQueryData(leaveKeys.request(request.id), request);
    void client.invalidateQueries({ queryKey: ['leave', 'requests'] });
    void client.invalidateQueries({ queryKey: ['leave', 'balance'] });
    void client.invalidateQueries({ queryKey: timesheetKeys.all });
  };
}

/** `POST /me/leave-requests`. */
export function useCreateLeaveRequest() {
  const onChanged = useLeaveInvalidation();
  return useMutation({
    mutationFn: (body: CreateLeaveRequest) => unwrap(api.POST('/api/v1/me/leave-requests', { body })),
    onSuccess: onChanged,
  });
}

/** `POST /me/leave-requests/{id}/cancel`. */
export function useCancelLeaveRequest() {
  const onChanged = useLeaveInvalidation();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.POST('/api/v1/me/leave-requests/{leaveRequestId}/cancel', {
          params: { path: { leaveRequestId: id } },
        }),
      ),
    onSuccess: onChanged,
  });
}
