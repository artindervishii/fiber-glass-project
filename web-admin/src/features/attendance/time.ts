/*
 * Converting between instants and wall-clock times in an employee's time zone, for showing an event's day and
 * for sending a corrected time. Nothing here computes hours.
 */

/** The calendar day ("2026-11-27") an instant falls on in a time zone. */
export function localDateOf(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

/** The wall-clock time ("07:12") of an instant in a time zone, for a time field's value. */
export function localTimeOf(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

/** Milliseconds a time zone is ahead of UTC at an instant. */
function offsetAt(instant: number, timeZone: string): number {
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
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * The UTC instant of a wall-clock time on a day in a time zone: "2026-11-27", "17:50", "Europe/Berlin" gives
 * "2026-11-27T16:50:00.000Z". `nextDay` moves it to the following calendar day (a stop after midnight).
 */
export function instantAt(date: string, time: string, timeZone: string, nextDay = false): string {
  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number);
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const wall = Date.UTC(year, month - 1, day + (nextDay ? 1 : 0), hour, minute);
  // Second pass with the offset at the found instant, for days on which the clocks change.
  const first = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(first, timeZone)).toISOString();
}
