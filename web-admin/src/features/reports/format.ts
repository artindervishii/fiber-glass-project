'use client';

import { useFormatter, useNow, useTimeZone, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { todayIn } from '@/components/date/dates';

/*
 * Display formatting shared by the approval, leave, project, announcement and report screens. It only formats
 * what the backend returns: minutes as h:mm, instants in a time zone, calendar days and day ranges. Nothing here
 * adds, subtracts or derives figures.
 */

/** "8:00", "0:45", "−2:00" for a number of minutes; whole minutes, as the backend sends them. */
export function formatDuration(minutes: number): string {
  const sign = minutes < 0 ? '−' : '';
  const absolute = Math.abs(Math.round(minutes));
  const hours = Math.floor(absolute / 60);
  const rest = absolute % 60;
  return `${sign}${hours}:${rest.toString().padStart(2, '0')}`;
}

/** An en dash between thin spaces, as CLDR separates ranges (and `i18n/albanianDates` writes them). */
const RANGE_SEPARATOR = '\u2009–\u2009';

/**
 * A formatted range with one fixed separator. Runtimes disagree on it: Node writes "1–5 Dec 2026" and
 * "30 Nov – 6 Dec 2026" with thin spaces, Chrome " – " with plain spaces in both. Text the server renders must
 * match the browser's, or hydration fails.
 */
export function steadyRange(text: string): string {
  return text.replace(/\s*–\s*/u, RANGE_SEPARATOR);
}

/** A calendar day as a Date at UTC midnight, formatted with timeZone UTC so it never shifts. */
export function dayDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export interface Formatters {
  /** "8:00" */
  duration: (minutes: number) => string;
  /** "8:00 h" */
  hours: (minutes: number) => string;
  /** "07:05" in the given zone (an employee's) or the viewer's. */
  time: (instant: string, timeZone?: string) => string;
  /** "Thu, 26 Nov" (with the year when it is not this year). */
  day: (iso: string) => string;
  /** "Thu, 26 Nov 2026" */
  dayFull: (iso: string) => string;
  /** The viewer's calendar day of an instant, as `day` shows it. */
  dayOf: (instant: string) => string;
  /** "26 Nov 2026" */
  date: (iso: string) => string;
  /** "December 2026" */
  month: (iso: string) => string;
  /** "21 – 31 Dec 2026"; one day gives "Fri, 4 Dec 2026". */
  range: (from: string, to: string) => string;
  /** "Today · 07:18", "Yesterday · 16:48", "Thu, 26 Nov · 07:18". */
  moment: (instant: string) => string;
  /** "Thu, 26 Nov 2026 · 07:18" */
  momentFull: (instant: string) => string;
  /** "3 days" */
  days: (count: number) => string;
  /** "+2 days", "−1 day": a change of a balance. */
  signedDays: (count: number) => string;
  /** "1.1 MB", "184 kB" */
  bytes: (size: number) => string;
  /** Grouped digits ("1,840"). */
  number: (value: number) => string;
}

export function useFormat(): Formatters {
  const t = useTranslations('reports.format');
  const format = useFormatter();
  const viewerZone = useTimeZone() ?? 'UTC';
  const now = useNow({ updateInterval: 60_000 });
  const today = todayIn(viewerZone, now);
  const yesterday = todayIn(viewerZone, new Date(now.getTime() - 86_400_000));
  const thisYear = today.slice(0, 4);

  return useMemo<Formatters>(() => {
    const time = (instant: string, timeZone?: string) =>
      format.dateTime(new Date(instant), {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: timeZone ?? viewerZone,
      });
    const day = (iso: string) =>
      format.dateTime(dayDate(iso), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(iso.slice(0, 4) === thisYear ? {} : { year: 'numeric' }),
        timeZone: 'UTC',
      });
    const dayFull = (iso: string) =>
      format.dateTime(dayDate(iso), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    return {
      duration: formatDuration,
      hours: (minutes) => t('hours', { value: formatDuration(minutes) }),
      time,
      day,
      dayFull,
      dayOf: (instant) => day(todayIn(viewerZone, new Date(instant))),
      date: (iso) =>
        format.dateTime(dayDate(iso), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
      month: (iso) => format.dateTime(dayDate(iso), { month: 'long', year: 'numeric', timeZone: 'UTC' }),
      range: (from, to) =>
        from === to
          ? dayFull(from)
          : steadyRange(
              format.dateTimeRange(dayDate(from), dayDate(to), {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'UTC',
              }),
            ),
      moment: (instant) => {
        const at = new Date(instant);
        const local = todayIn(viewerZone, at);
        const clock = time(instant);
        if (local === today) return t('today', { time: clock });
        if (local === yesterday) return t('yesterday', { time: clock });
        return t('dayAndTime', { day: day(local), time: clock });
      },
      momentFull: (instant) =>
        t('dayAndTime', { day: dayFull(todayIn(viewerZone, new Date(instant))), time: time(instant) }),
      days: (count) => t('days', { count }),
      signedDays: (count) =>
        `${count > 0 ? '+' : count < 0 ? '−' : ''}${t('days', { count: Math.abs(count) })}`,
      bytes: (size) =>
        size >= 1_000_000
          ? format.number(size / 1_000_000, {
              style: 'unit',
              unit: 'megabyte',
              unitDisplay: 'short',
              maximumFractionDigits: 1,
            })
          : format.number(Math.max(1, Math.round(size / 1000)), {
              style: 'unit',
              unit: 'kilobyte',
              unitDisplay: 'short',
            }),
      number: (value) => format.number(value),
    };
  }, [format, t, thisYear, today, viewerZone, yesterday]);
}
