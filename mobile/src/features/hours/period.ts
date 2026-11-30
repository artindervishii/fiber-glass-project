import { addDays, addMonths, addWeeks, format, startOfISOWeek } from 'date-fns';

import { parseLocalDate, toIsoDate } from '@/i18n/format';

/**
 * Week and month navigation for the Hours tab. Weeks are identified by their Monday ("2026-11-23"),
 * months by "YYYY-MM". These are the values sent to the API and used in query keys.
 */

/** Monday of the ISO week containing `date`, as "YYYY-MM-DD". */
export function weekStartOf(date: Date): string {
  return toIsoDate(startOfISOWeek(date));
}

export function shiftWeek(weekStart: string, delta: number): string {
  return toIsoDate(addWeeks(parseLocalDate(weekStart), delta));
}

/** "YYYY-MM" for the month containing `date`. */
export function monthOf(date: Date): string {
  return format(date, 'yyyy-MM');
}

/** First day of a "YYYY-MM" month. */
export function monthStart(month: string): Date {
  return parseLocalDate(`${month}-01`);
}

export function shiftMonth(month: string, delta: number): string {
  return monthOf(addMonths(monthStart(month), delta));
}

/** Weeks after the current one have nothing recorded yet: navigation stops at the current week. */
export function canGoToNextWeek(weekStart: string, today: Date): boolean {
  return weekStart < weekStartOf(today);
}

export function canGoToNextMonth(month: string, today: Date): boolean {
  return month < monthOf(today);
}

/** The month that shows a week when switching from Week to Month: the month of its Thursday (ISO rule). */
export function monthOfWeek(weekStart: string): string {
  return monthOf(addDays(parseLocalDate(weekStart), 3));
}

/** The week to show when switching from Month to Week: the current week for this month, else its first week. */
export function weekOfMonth(month: string, today: Date): string {
  if (month === monthOf(today)) return weekStartOf(today);
  return weekStartOf(monthStart(month));
}

/** True when every day of the period lies before today (past weeks/months show "Missing" instead of "Remaining"). */
export function isPastPeriod(endDate: string, today: Date): boolean {
  return endDate < toIsoDate(today);
}

/** True for a real calendar date written as "YYYY-MM-DD" (route params come from deep links). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [, month, day] = value.split('-').map(Number);
  if (!month || !day) return false;
  return toIsoDate(parseLocalDate(value)) === value;
}
