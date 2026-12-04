import type { BadgeTone } from '@/components/feedback/StatusBadge';
import { addDaysIso, type IsoDate } from '@/components/date/dates';
import { CALENDAR_MAX_DAYS, type LeaveCalendar, type LeaveCalendarDay, type LeaveType } from './api';

/*
 * How leave is shown: colours per type, the days of a period, and the leave days of one employee grouped into
 * bars. Display only; working days, balances and overlaps come from the backend.
 */

export const LEAVE_TYPE_TONE: Record<LeaveType, BadgeTone> = {
  ANNUAL: 'accent',
  SICK: 'violet',
  UNPAID: 'neutral',
  OTHER: 'neutral',
};

/** Every calendar day from `from` to `to`, both included. */
export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const dates: IsoDate[] = [];
  for (let day = from; day <= to; day = addDaysIso(day, 1)) dates.push(day);
  return dates;
}

/** Saturday or Sunday (shaded in the grid; the employee's schedule decides what counts as a working day). */
export function isWeekend(iso: IsoDate): boolean {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

/**
 * The days around a request shown in its availability grid: two days either side, at most the calendar's limit
 * from the first shown day.
 */
export function windowAround(start: IsoDate, end: IsoDate, padding = 2): { from: IsoDate; to: IsoDate } {
  const from = addDaysIso(start, -padding);
  const wanted = addDaysIso(end, padding);
  const last = addDaysIso(from, CALENDAR_MAX_DAYS - 1);
  return { from, to: wanted < last ? wanted : last };
}

/** One leave request inside the shown period: from its first to its last leave day there. */
export interface LeaveBar {
  leaveRequestId: string;
  type: LeaveType;
  status: LeaveCalendarDay['status'];
  paid: boolean;
  from: IsoDate;
  to: IsoDate;
}

/** An employee's leave days grouped per request, in date order. */
export function leaveBars(days: readonly LeaveCalendarDay[]): LeaveBar[] {
  const bars = new Map<string, LeaveBar>();
  for (const day of days) {
    const bar = bars.get(day.leaveRequestId);
    if (!bar) {
      bars.set(day.leaveRequestId, {
        leaveRequestId: day.leaveRequestId,
        type: day.type,
        status: day.status,
        paid: day.paid,
        from: day.date,
        to: day.date,
      });
    } else {
      if (day.date < bar.from) bar.from = day.date;
      if (day.date > bar.to) bar.to = day.date;
    }
  }
  return [...bars.values()].sort((a, b) => a.from.localeCompare(b.from));
}

/** Public holidays by region and date ("DE-SN" → "2026-12-25" → "1. Weihnachtstag"). */
export function holidayIndex(calendar: Pick<LeaveCalendar, 'holidays'> | undefined) {
  const index = new Map<string, Map<IsoDate, string>>();
  for (const region of calendar?.holidays ?? []) {
    index.set(region.region, new Map(region.holidays.map((holiday) => [holiday.date, holiday.name])));
  }
  return index;
}
