'use client';

import { useFormatter, useTimeZone } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { toDate } from '@/components/date/dates';

/*
 * Lengths of time arrive from the backend as whole minutes and are shown as h:mm ("37:30"), never computed here.
 * Clock times are instants shown in a time zone: the employee's own where the backend names it (a timesheet day,
 * an attendance event), otherwise the viewer's.
 */

/** "37:30" from 2250 minutes; negative values keep a minus sign ("−1:50"). */
export function hoursMinutes(minutes: number, groupHours?: (hours: number) => string): string {
  const sign = minutes < 0 ? '−' : '';
  const value = Math.abs(Math.round(minutes));
  const hours = Math.floor(value / 60);
  return `${sign}${groupHours ? groupHours(hours) : hours}:${String(value % 60).padStart(2, '0')}`;
}

export interface DurationFormat {
  /** "37:30", "1,482:35" (thousands grouped in the reading language). */
  duration: (minutes: number) => string;
  /** "+2:15", "−0:30", "0:00": overtime and differences. */
  signed: (minutes: number) => string;
}

export function useDurationFormat(): DurationFormat {
  const format = useFormatter();
  return useMemo(() => {
    const group = (hours: number) => format.number(hours, { useGrouping: true, maximumFractionDigits: 0 });
    return {
      duration: (minutes) => hoursMinutes(minutes, group),
      signed: (minutes) => (minutes > 0 ? `+${hoursMinutes(minutes, group)}` : hoursMinutes(minutes, group)),
    };
  }, [format]);
}

/** Clock time ("07:12") of an instant, in the given time zone or the viewer's. */
export function useClockTime(): (instant: string, timeZone?: string) => string {
  const format = useFormatter();
  const viewerZone = useTimeZone() ?? 'UTC';
  return useCallback(
    (instant, timeZone) =>
      format.dateTime(new Date(instant), {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: timeZone ?? viewerZone,
      }),
    [format, viewerZone],
  );
}

/** Calendar days as people read them: "Fri, 27 Nov", "Friday, 27 November 2026", "27 Nov 2026". */
export function useDayFormat() {
  const format = useFormatter();
  return useMemo(
    () => ({
      short: (iso: string) =>
        format.dateTime(toDate(iso), { weekday: 'short', day: 'numeric', month: 'short' }),
      long: (iso: string) =>
        format.dateTime(toDate(iso), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      medium: (iso: string) =>
        format.dateTime(toDate(iso), { day: 'numeric', month: 'short', year: 'numeric' }),
      weekday: (iso: string) => format.dateTime(toDate(iso), { weekday: 'short' }),
      dayOfMonth: (iso: string) => format.dateTime(toDate(iso), { day: 'numeric' }),
      /** "23 – 29 Nov 2026" */
      range: (from: string, to: string) =>
        format.dateTimeRange(toDate(from), toDate(to), { day: 'numeric', month: 'short', year: 'numeric' }),
      month: (iso: string) => format.dateTime(toDate(iso), { month: 'long', year: 'numeric' }),
      /**
       * "23 Nov – 29 Nov 2026" from two plain dates, for text the server renders: range formatting differs
       * between the server's and the browser's ICU versions, which breaks hydration.
       */
      span: (from: string, to: string) =>
        `${format.dateTime(toDate(from), { day: 'numeric', month: 'short' })} – ${format.dateTime(
          toDate(to),
          {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          },
        )}`,
    }),
    [format],
  );
}

/** Share of a target as a 0–1 ratio for progress bars; the figures themselves come from the backend. */
export function progressRatio(value: number, target: number): number {
  if (target <= 0) return value > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, value / target));
}
