import {
  addDays,
  addMonths,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  format,
  isValid,
  parse,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
} from 'date-fns';

/*
 * Calendar days travel as ISO dates ("2026-11-27"), never as instants, so a day never shifts with the
 * viewer's time zone. Weeks start on Monday and dates are shown as DD.MM.YYYY, as drawn.
 */

export type IsoDate = string;

export interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

const WEEK = { weekStartsOn: 1 } as const;

export function toDate(iso: IsoDate): Date {
  return parseISO(iso);
}

export function toIso(date: Date): IsoDate {
  return format(date, 'yyyy-MM-dd');
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

/** "27.11.2026" */
export function formatDisplayDate(iso: IsoDate): string {
  return format(toDate(iso), 'dd.MM.yyyy');
}

/** Reads a typed "27.11.2026" (also "27.11.26" and "2026-11-27"); undefined when it is not a real date. */
export function parseDisplayDate(text: string): IsoDate | undefined {
  const value = text.trim();
  if (isIsoDate(value)) return value;
  for (const pattern of ['dd.MM.yyyy', 'd.M.yyyy', 'dd.MM.yy', 'd.M.yy']) {
    const date = parse(value, pattern, new Date(2000, 0, 1));
    if (isValid(date) && date.getFullYear() >= 1900) return toIso(date);
  }
  return undefined;
}

/** Today's date in a time zone (the signed-in user's), as an ISO date. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Offset of a time zone from UTC at an instant, in milliseconds (Europe/Berlin in winter: 3 600 000). */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * The instant a calendar day begins in a time zone, for filters that take instants:
 * "2026-11-27" in Europe/Berlin is "2026-11-26T23:00:00.000Z".
 */
export function startOfDayInstant(iso: IsoDate, timeZone: string): string {
  const [year = 1970, month = 1, day = 1] = iso.split('-').map(Number);
  const midnight = Date.UTC(year, month - 1, day);
  // Second pass with the offset at the found instant, for days on which the clocks change.
  const first = midnight - zoneOffset(midnight, timeZone);
  return new Date(midnight - zoneOffset(first, timeZone)).toISOString();
}

export function addDaysIso(iso: IsoDate, days: number): IsoDate {
  return toIso(addDays(toDate(iso), days));
}

export function addMonthsIso(iso: IsoDate, months: number): IsoDate {
  return toIso(addMonths(toDate(iso), months));
}

export function startOfMonthIso(iso: IsoDate): IsoDate {
  return toIso(startOfMonth(toDate(iso)));
}

/** The 6×7 grid of days for the month containing `monthIso`, Monday first. */
export function monthGrid(monthIso: IsoDate): IsoDate[][] {
  const first = startOfWeek(startOfMonth(toDate(monthIso)), WEEK);
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => toIso(addDays(first, week * 7 + day))),
  );
}

/** Monday-first weekday dates of any week, for header labels. */
export function weekDays(): Date[] {
  const monday = startOfWeek(new Date(2026, 0, 5), WEEK);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function isSameMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

export function inRange(iso: IsoDate, range: Partial<DateRange> | undefined): boolean {
  if (!range?.from || !range.to) return false;
  return iso >= range.from && iso <= range.to;
}

export type RangePreset = 'today' | 'thisWeek' | 'thisMonth' | 'lastMonth' | 'thisQuarter';

export const RANGE_PRESETS: readonly RangePreset[] = [
  'today',
  'thisWeek',
  'thisMonth',
  'lastMonth',
  'thisQuarter',
];

export function presetRange(preset: RangePreset, today: IsoDate): DateRange {
  const date = toDate(today);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'thisWeek':
      return { from: toIso(startOfWeek(date, WEEK)), to: toIso(endOfWeek(date, WEEK)) };
    case 'thisMonth':
      return { from: toIso(startOfMonth(date)), to: toIso(endOfMonth(date)) };
    case 'lastMonth': {
      const last = addMonths(date, -1);
      return { from: toIso(startOfMonth(last)), to: toIso(endOfMonth(last)) };
    }
    case 'thisQuarter':
      return { from: toIso(startOfQuarter(date)), to: toIso(endOfQuarter(date)) };
  }
}

/** The preset a range equals, if any ("Custom" otherwise). */
export function matchingPreset(range: DateRange | undefined, today: IsoDate): RangePreset | undefined {
  if (!range) return undefined;
  return RANGE_PRESETS.find((preset) => {
    const candidate = presetRange(preset, today);
    return candidate.from === range.from && candidate.to === range.to;
  });
}
