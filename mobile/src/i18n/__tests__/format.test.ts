import { initI18n } from '..';
import {
  formatDuration,
  formatTime,
  formatTimer,
  formatWeekLabel,
  formatDayRange,
  formatWeekRange,
  formatWeekdayDate,
  formatWeekdayShort,
  formatWeekdayShortDate,
  formatWorkDays,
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
    expect(formatWeekdayDate(friday, 'sq')).toBe('E premte, 27 nëntor');
  });

  it('formats short dates as drawn', () => {
    expect(formatWeekdayShortDate(friday, 'en')).toBe('Fri, 27 Nov');
    expect(formatWeekdayShortDate(friday, 'de')).toBe('Fr., 27. Nov.');
    expect(formatWeekdayShortDate(friday, 'sq')).toBe('Pre, 27 nën');
  });

  it('formats weekday labels per language', () => {
    expect(formatWeekdayShort(parseLocalDate('2026-11-23'), 'en')).toBe('Mo');
    expect(formatWeekdayShort(parseLocalDate('2026-11-24'), 'de')).toBe('Di');
    expect(formatWeekdayShort(parseLocalDate('2026-11-23'), 'sq')).toBe('Hën');
    expect(formatWeekdayShort(parseLocalDate('2026-11-29'), 'sq')).toBe('Die');
  });

  it('labels the ISO week', () => {
    expect(formatWeekRange(friday, 'en')).toBe('23 – 29 Nov');
    expect(formatWeekRange(parseLocalDate('2026-12-01'), 'en')).toBe('30 Nov – 6 Dec');
    expect(formatWeekRange(parseLocalDate('2026-12-01'), 'sq')).toBe('30 nën – 6 dhj');
    expect(formatWeekLabel(friday, 'en')).toBe('KW 48 · 23 – 29 Nov');
    expect(formatWeekLabel(friday, 'sq')).toBe('Java 48 · 23 – 29 nëntor');
    expect(formatWeekLabel(friday, 'de')).toMatch(/^KW 48 · 23\. – 29\. Nov\.?$/);
  });

  it('formats a date range heading without mixing short and long months', () => {
    const d = (iso: string) => parseLocalDate(iso);
    expect(formatDayRange(d('2026-12-21'), d('2026-12-28'), 'en')).toBe('21 – 28 Dec 2026');
    expect(formatDayRange(d('2026-11-30'), d('2026-12-02'), 'en')).toBe('30 Nov – 2 Dec 2026');
    expect(formatDayRange(d('2026-12-29'), d('2027-02-12'), 'en')).toBe('29 Dec 2026 – 12 Feb 2027');
    expect(formatDayRange(d('2026-12-14'), d('2026-12-14'), 'en')).toBe('14 December 2026');
    expect(formatDayRange(d('2026-12-14'), d('2026-12-18'), 'de')).toMatch(/^14\. – 18\. Dez\.? 2026$/);
    expect(formatDayRange(d('2026-12-14'), d('2026-12-18'), 'sq')).toBe('14 – 18 dhjetor 2026');
  });

  it('uses ISO week numbering at the year boundary', () => {
    expect(formatWeekLabel(parseLocalDate('2027-01-01'), 'en')).toMatch(/^KW 53 /);
  });
});

describe('formatWorkDays', () => {
  it('shows a run of days as a range and anything else as a list', () => {
    expect(formatWorkDays(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], 'en')).toBe('Mon – Fri');
    expect(formatWorkDays(['FRIDAY', 'MONDAY', 'WEDNESDAY'], 'en')).toBe('Mon, Wed, Fri');
    expect(formatWorkDays(['MONDAY', 'TUESDAY'], 'de')).toBe('Mo, Di');
    expect(formatWorkDays(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'], 'sq')).toBe(
      'Hën – Sht',
    );
    expect(formatWorkDays([], 'en')).toBe('');
  });
});
