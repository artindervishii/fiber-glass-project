/**
 * Wall-clock times in the employee's time zone ("16:20" on 2026-11-26 in Europe/Berlin) and the UTC
 * instants the API expects. Works across daylight-saving changes.
 */

const MINUTE_MS = 60_000;
const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "7:05" / "07:05" → minutes since midnight; null when not a valid 24-hour time. */
export function parseHhmm(value: string): number | null {
  const match = HHMM.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatHhmm(minutesOfDay: number): string {
  const hours = Math.floor(minutesOfDay / 60);
  const minutes = minutesOfDay % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Formats digits as they are typed: "1620" → "16:20", "705" → "7:05". */
export function formatTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, digits.length - 2)}:${digits.slice(-2)}`;
}

/** Normalises a valid entry to "HH:mm" (on blur); anything else is returned unchanged. */
export function normaliseHhmm(value: string): string {
  const minutes = parseHhmm(value);
  return minutes === null ? value : formatHhmm(minutes);
}

/** Offset of `timeZone` from UTC at `instantMs`, in minutes (Berlin in winter: 60). */
function zoneOffsetMinutes(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const wallAsUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  );
  return Math.round((wallAsUtc - Math.floor(instantMs / 1000) * 1000) / MINUTE_MS);
}

/**
 * UTC instant ("2026-11-26T15:20:00Z") of a wall-clock time on a calendar day in `timeZone` (device
 * zone when absent). `minutesOfDay` may exceed 24 h for a time on the following day.
 */
export function zonedTimeToInstant(isoDate: string, minutesOfDay: number, timeZone?: string): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  let instant: number;
  if (!timeZone) {
    instant = new Date(y, m - 1, d, 0, minutesOfDay).getTime();
  } else {
    const wallAsUtc = Date.UTC(y, m - 1, d, 0, minutesOfDay);
    // Two passes settle the offset when the first guess lands on the other side of a DST change.
    const first = wallAsUtc - zoneOffsetMinutes(wallAsUtc, timeZone) * MINUTE_MS;
    instant = wallAsUtc - zoneOffsetMinutes(first, timeZone) * MINUTE_MS;
  }
  return new Date(instant).toISOString().replace('.000Z', 'Z');
}

/** Wall-clock "HH:mm" of an instant in `timeZone` (device zone when absent). */
export function instantToHhmm(instant: string, timeZone?: string): string {
  const ms = Date.parse(instant);
  if (!timeZone) {
    const date = new Date(ms);
    return formatHhmm(date.getHours() * 60 + date.getMinutes());
  }
  const local = ms + zoneOffsetMinutes(ms, timeZone) * MINUTE_MS;
  const date = new Date(local);
  return formatHhmm(date.getUTCHours() * 60 + date.getUTCMinutes());
}

/** Whole minutes between two instants. */
export function minutesBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / MINUTE_MS);
}
