import { getISOWeek } from 'date-fns';

export type DayPart = 'morning' | 'afternoon' | 'evening';

/** Wall-clock parts of an instant in a time zone. */
function zonedParts(now: Date, timeZone: string): { year: number; month: number; day: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour') };
}

/** Morning until 12:00, afternoon until 18:00, evening after, in the user's time zone. */
export function dayPart(now: Date, timeZone: string): DayPart {
  const { hour } = zonedParts(now, timeZone);
  if (hour < 12) return 'morning';
  return hour < 18 ? 'afternoon' : 'evening';
}

/** ISO week number of the user's calendar day ("Week 48"). */
export function isoWeek(now: Date, timeZone: string): number {
  const { year, month, day } = zonedParts(now, timeZone);
  return getISOWeek(new Date(year, month - 1, day));
}
