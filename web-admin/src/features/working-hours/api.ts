'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { startOfISOWeek } from 'date-fns';
import type { components } from '@/api/schema';
import { toDate, toIso } from '@/components/date/dates';
import { api, unwrap } from '@/lib/api/client';

export type TimesheetWeek = components['schemas']['TimesheetWeekResponse'];
export type TimesheetMonth = components['schemas']['TimesheetMonthResponse'];
export type TimesheetDay = components['schemas']['TimesheetDayResponse'];
export type DaySummary = components['schemas']['TimesheetDaySummary'];
export type WorkSession = components['schemas']['WorkSessionResponse'];
export type WeekReview = components['schemas']['WeekReviewResponse'];
export type WeekReviewStatus = WeekReview['status'];
export type WeekReviewOverview = components['schemas']['WeekReviewOverview'];
export type SummaryRow = components['schemas']['TimesheetSummaryRow'];
export type DayStatus = DaySummary['statuses'][number];

export const WEEK_REVIEW_STATUSES: readonly WeekReviewStatus[] = [
  'NOT_REVIEWED',
  'REOPENED',
  'CLARIFICATION_REQUESTED',
  'APPROVED',
];

/** The Monday of the ISO week containing a day. */
export function weekStartOf(iso: string): string {
  return toIso(startOfISOWeek(toDate(iso)));
}

export const hoursKeys = {
  all: ['hours'] as const,
  week: (employeeId: string, date: string) => ['hours', 'week', employeeId, date] as const,
  month: (employeeId: string, month: string) => ['hours', 'month', employeeId, month] as const,
  day: (employeeId: string, date: string) => ['hours', 'day', employeeId, date] as const,
  review: (employeeId: string, weekStart: string) => ['hours', 'review', employeeId, weekStart] as const,
  reviews: (query: WeekReviewQuery) => ['hours', 'reviews', query] as const,
  overview: (query: Omit<WeekReviewQuery, 'status' | 'page' | 'size'>) =>
    ['hours', 'overview', query] as const,
  summary: (query: SummaryQuery) => ['hours', 'summary', query] as const,
};

export function useEmployeeWeek(employeeId: string, date: string, enabled = true) {
  return useQuery({
    queryKey: hoursKeys.week(employeeId, weekStartOf(date)),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/timesheets/week', {
          params: { path: { employeeId }, query: { date: weekStartOf(date) } },
          signal,
        }),
      ),
    enabled,
  });
}

/** `month` is YYYY-MM. */
export function useEmployeeMonth(employeeId: string, month: string, enabled = true) {
  return useQuery({
    queryKey: hoursKeys.month(employeeId, month),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/timesheets/month', {
          params: { path: { employeeId }, query: { month } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One day with its sessions, breaks and recorded locations; the backend audits every read. */
export function useEmployeeDay(employeeId: string, date: string | undefined) {
  return useQuery({
    queryKey: hoursKeys.day(employeeId, date ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/timesheets/days/{date}', {
          params: { path: { employeeId, date: date ?? '' } },
          signal,
        }),
      ),
    enabled: Boolean(employeeId && date),
  });
}

export function useWeekReview(employeeId: string, weekStart: string, enabled = true) {
  return useQuery({
    queryKey: hoursKeys.review(employeeId, weekStart),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/week-reviews/{weekStart}', {
          params: { path: { employeeId, weekStart } },
          signal,
        }),
      ),
    enabled,
  });
}

export interface WeekReviewQuery {
  weekStart: string;
  teamId?: string;
  status?: WeekReviewStatus;
  search?: string;
  page: number;
  size: number;
}

export function useWeekReviews(query: WeekReviewQuery, enabled = true) {
  return useQuery({
    queryKey: hoursKeys.reviews(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/week-reviews', {
          params: {
            query: {
              weekStart: query.weekStart,
              page: query.page,
              size: query.size,
              sort: ['lastName,asc', 'firstName,asc'],
              ...(query.teamId ? { teamId: query.teamId } : {}),
              ...(query.status ? { status: query.status } : {}),
              ...(query.search ? { search: query.search } : {}),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useWeekReviewOverview(
  query: Omit<WeekReviewQuery, 'status' | 'page' | 'size'>,
  enabled = true,
) {
  return useQuery({
    queryKey: hoursKeys.overview(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/week-reviews/overview', {
          params: {
            query: {
              weekStart: query.weekStart,
              ...(query.teamId ? { teamId: query.teamId } : {}),
              ...(query.search ? { search: query.search } : {}),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export interface SummaryQuery {
  from: string;
  to: string;
  teamId?: string;
  search?: string;
  page: number;
  size: number;
}

export function useTimesheetSummary(query: SummaryQuery, enabled = true) {
  return useQuery({
    queryKey: hoursKeys.summary(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/timesheets/summary', {
          params: {
            query: {
              from: query.from,
              to: query.to,
              page: query.page,
              size: query.size,
              sort: ['lastName,asc', 'firstName,asc'],
              active: true,
              ...(query.teamId ? { teamId: query.teamId } : {}),
              ...(query.search ? { search: query.search } : {}),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

function useInvalidateReviews() {
  const queryClient = useQueryClient();
  return (review: WeekReview) => {
    queryClient.setQueryData(hoursKeys.review(review.employee.id, review.weekStart), review);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['hours', 'reviews'] }),
      queryClient.invalidateQueries({ queryKey: ['hours', 'overview'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };
}

export interface ReviewTarget {
  employeeId: string;
  weekStart: string;
  version: number;
}

export function approveWeek(target: ReviewTarget, note?: string) {
  return unwrap(
    api.POST('/api/v1/employees/{employeeId}/week-reviews/{weekStart}/approve', {
      params: { path: { employeeId: target.employeeId, weekStart: target.weekStart } },
      body: { version: target.version, ...(note ? { note } : {}) },
    }),
  );
}

export function useApproveWeeks() {
  const invalidate = useInvalidateReviews();
  const queryClient = useQueryClient();
  return useMutation({
    /** One request per week (the backend approves one employee's week at a time); failures are reported. */
    mutationFn: async ({ targets, note }: { targets: readonly ReviewTarget[]; note?: string }) => {
      const approved: WeekReview[] = [];
      const failed: { target: ReviewTarget; error: unknown }[] = [];
      for (const target of targets) {
        try {
          approved.push(await approveWeek(target, note));
        } catch (error) {
          failed.push({ target, error });
        }
      }
      return { approved, failed };
    },
    onSettled: async (result) => {
      await Promise.all((result?.approved ?? []).map((review) => invalidate(review)));
      if (!result?.approved.length) await queryClient.invalidateQueries({ queryKey: ['hours', 'reviews'] });
    },
  });
}

export function useRequestClarification() {
  const invalidate = useInvalidateReviews();
  return useMutation({
    mutationFn: ({ target, message }: { target: ReviewTarget; message: string }) =>
      unwrap(
        api.POST('/api/v1/employees/{employeeId}/week-reviews/{weekStart}/request-clarification', {
          params: { path: { employeeId: target.employeeId, weekStart: target.weekStart } },
          body: { message, version: target.version },
        }),
      ),
    onSuccess: (review) => invalidate(review),
  });
}
