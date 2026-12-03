import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { useMyProfile } from '@/features/profile/api';

/**
 * Query keys shared with other features: Home's week strand reads `week(<Monday>)`, and anything that
 * changes recorded time (sync, corrections) invalidates the `all` prefix.
 */
export const timesheetKeys = {
  all: ['timesheets'] as const,
  week: (weekStart: string) => ['timesheets', 'week', weekStart] as const,
  month: (month: string) => ['timesheets', 'month', month] as const,
  day: (date: string) => ['timesheets', 'day', date] as const,
};

/** `GET /me/timesheets/week` for the week starting on `weekStart` (a Monday). */
export function useTimesheetWeek(weekStart: string) {
  return useQuery({
    queryKey: timesheetKeys.week(weekStart),
    queryFn: () => unwrap(api.GET('/api/v1/me/timesheets/week', { params: { query: { date: weekStart } } })),
    placeholderData: keepPreviousData,
  });
}

/** `GET /me/timesheets/month` for "YYYY-MM". */
export function useTimesheetMonth(month: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: timesheetKeys.month(month),
    queryFn: () => unwrap(api.GET('/api/v1/me/timesheets/month', { params: { query: { month } } })),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** `GET /me/timesheets/days/{date}`. */
export function useTimesheetDay(date: string) {
  return useQuery({
    queryKey: timesheetKeys.day(date),
    queryFn: () => unwrap(api.GET('/api/v1/me/timesheets/days/{date}', { params: { path: { date } } })),
  });
}

/**
 * The employee's IANA time zone: clock times are shown as the employee lives them, not in the phone's
 * zone. Falls back to the device zone until the profile has loaded.
 */
export function useEmployeeTimeZone(): string | undefined {
  return useMyProfile().data?.timeZone;
}
