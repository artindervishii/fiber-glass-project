import { initI18n } from '..';
import {
  formatDuration,
  formatTime,
  formatTimer,
  formatWeekLabel,
  formatWeekRange,
  formatWeekdayDate,
  formatWeekdayShort,
  parseLocalDate,
  toIsoDate,
} from '../format';

beforeAll(() => {
  initI18n('en');
});

describe('formatDuration', () => {
  it('formats minutes as h:mm', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(30)).toBe('0:30');
    expect(formatDuration(507)).toBe('8:27');
    expect(formatDuration(2400)).toBe('40:00');
    expect(formatDuration(-65)).toBe('-1:05');
  });
});

describe('formatTimer', () => {
  it('formats seconds as hh:mm:ss and never goes negative', () => {
    expect(formatTimer(4 * 3600 + 2 * 60 + 18)).toBe('04:02:18');
    expect(formatTimer(59.9)).toBe('00:00:59');
    expect(formatTimer(-5)).toBe('00:00:00');
  });
});

describe('formatTime', () => {
  it('uses a 24-hour clock in the given time zone', () => {
    const instant = '2026-11-29T13:07:00Z';
    expect(formatTime(instant, 'Europe/Berlin')).toBe('14:07');
    expect(formatTime(instant, 'UTC')).toBe('13:07');
  });

  it('handles daylight saving time in the employee zone', () => {
    expect(formatTime('2026-07-01T05:12:00Z', 'Europe/Berlin')).toBe('07:12');
    expect(formatTime('2026-01-15T06:12:00Z', 'Europe/Berlin')).toBe('07:12');
  });
});

describe('dates', () => {
  const friday = parseLocalDate('2026-11-27');

  it('parses API calendar dates as local days', () => {
    expect(toIsoDate(friday)).toBe('2026-11-27');
    expect(friday.getDay()).toBe(5);
  });

  it('formats the home header date per language', () => {
    expect(formatWeekdayDate(friday, 'en')).toBe('Friday, 27 November');
    expect(formatWeekdayDate(friday, 'de')).toBe('Freitag, 27. November');
    expect(formatWeekdayDate(friday, 'sq')).toBe('Premte, 27 Nëntor');
  });

  it('formats two-letter weekdays', () => {
    expect(formatWeekdayShort(parseLocalDate('2026-11-23'), 'en')).toBe('Mo');
    expect(formatWeekdayShort(parseLocalDate('2026-11-24'), 'de')).toBe('Di');
  });

  it('labels the ISO week', () => {
    expect(formatWeekRange(friday, 'en')).toBe('23 – 29 Nov');
    expect(formatWeekRange(parseLocalDate('2026-12-01'), 'en')).toBe('30 Nov – 6 Dec');
    expect(formatWeekLabel(friday, 'en')).toBe('Week 48 · 23 – 29 Nov');
    expect(formatWeekLabel(friday, 'de')).toMatch(/^KW 48 · 23\. – 29\. Nov\.?$/);
  });

  it('uses ISO week numbering at the year boundary', () => {
    expect(formatWeekLabel(parseLocalDate('2027-01-01'), 'en')).toMatch(/^Week 53 /);
  });
});
