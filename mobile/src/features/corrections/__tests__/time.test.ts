import {
  formatTimeInput,
  instantToHhmm,
  minutesBetween,
  normaliseHhmm,
  parseHhmm,
  zonedTimeToInstant,
} from '../time';

const BERLIN = 'Europe/Berlin';

describe('typed times', () => {
  it('formats digits while typing', () => {
    expect(formatTimeInput('1')).toBe('1');
    expect(formatTimeInput('16')).toBe('16');
    expect(formatTimeInput('162')).toBe('1:62');
    expect(formatTimeInput('1620')).toBe('16:20');
    expect(formatTimeInput('16:205')).toBe('16:20');
    expect(formatTimeInput('7a05')).toBe('7:05');
  });

  it('accepts only real 24-hour times', () => {
    expect(parseHhmm('07:05')).toBe(425);
    expect(parseHhmm('7:05')).toBe(425);
    expect(parseHhmm('23:59')).toBe(1439);
    expect(parseHhmm('24:00')).toBeNull();
    expect(parseHhmm('1:62')).toBeNull();
    expect(parseHhmm('')).toBeNull();
    expect(normaliseHhmm('7:05')).toBe('07:05');
    expect(normaliseHhmm('7:6')).toBe('7:6');
  });
});

describe('employee time zone', () => {
  it('turns a wall-clock time into the UTC instant, winter and summer', () => {
    expect(zonedTimeToInstant('2026-11-26', 16 * 60 + 20, BERLIN)).toBe('2026-11-26T15:20:00Z');
    expect(zonedTimeToInstant('2026-07-01', 7 * 60, BERLIN)).toBe('2026-07-01T05:00:00Z');
  });

  it('handles the days the clocks change', () => {
    // 29 Mar 2026: 02:00 → 03:00. 06:00 is already summer time.
    expect(zonedTimeToInstant('2026-03-29', 6 * 60, BERLIN)).toBe('2026-03-29T04:00:00Z');
    // 25 Oct 2026: 03:00 → 02:00. 16:00 is winter time again; the shift is 1 h longer.
    const start = zonedTimeToInstant('2026-10-25', 0, BERLIN);
    const end = zonedTimeToInstant('2026-10-25', 8 * 60, BERLIN);
    expect(minutesBetween(start, end)).toBe(9 * 60);
  });

  it('reads instants back as the employee sees them', () => {
    expect(instantToHhmm('2026-11-26T15:20:00Z', BERLIN)).toBe('16:20');
    expect(instantToHhmm('2026-07-01T05:00:00Z', BERLIN)).toBe('07:00');
    expect(instantToHhmm('2026-11-26T15:20:00Z', 'Europe/Tirane')).toBe('16:20');
    expect(instantToHhmm('2026-11-26T15:20:00Z', 'America/New_York')).toBe('10:20');
  });
});
