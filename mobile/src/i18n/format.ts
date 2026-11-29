import {
  endOfISOWeek,
  format as formatDateFns,
  getISOWeek,
  isSameMonth,
  startOfISOWeek,
  type Locale,
} from 'date-fns';
import { de } from 'date-fns/locale/de';
import { enGB } from 'date-fns/locale/en-GB';
import { sq } from 'date-fns/locale/sq';
import i18next, { t as translate } from 'i18next';

import { isLanguage, type Language } from './resources';

const DATE_FNS_LOCALES: Record<Language, Locale> = { en: enGB, de, sq };

/** date-fns patterns per language. English follows the design ("Friday, 27 November"). */
const PATTERNS: Record<
  Language,
  {
    weekdayDayMonth: string;
    dayMonth: string;
    dayMonthYear: string;
    dayShortMonth: string;
    weekdayShort: string;
  }
> = {
  en: {
    weekdayDayMonth: 'EEEE, d MMMM',
    dayMonth: 'd MMMM',
    dayMonthYear: 'd MMMM yyyy',
    dayShortMonth: 'd MMM',
    weekdayShort: 'EEEEEE',
  },
  de: {
    weekdayDayMonth: 'EEEE, d. MMMM',
    dayMonth: 'd. MMMM',
    dayMonthYear: 'd. MMMM yyyy',
    dayShortMonth: 'd. MMM',
    weekdayShort: 'EEEEEE',
  },
  sq: {
    weekdayDayMonth: 'EEEE, d MMMM',
    dayMonth: 'd MMMM',
    dayMonthYear: 'd MMMM yyyy',
    dayShortMonth: 'd MMM',
    weekdayShort: 'EEEEEE',
  },
};

function lang(language?: Language): Language {
  if (language) return language;
  return isLanguage(i18next.language) ? i18next.language : 'en';
}

function toDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Calendar dates from the API ("2026-11-27") are local days, never instants. */
export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) throw new Error(`Invalid date: ${isoDate}`);
  return new Date(y, m - 1, d);
}

export function toIsoDate(date: Date): string {
  return formatDateFns(date, 'yyyy-MM-dd');
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * 24-hour clock time ("07:12"). With `timeZone` (IANA, e.g. the employee's zone) the instant is shown in
 * that zone; otherwise in the device zone.
 */
export function formatTime(value: Date | string | number, timeZone?: string): string {
  const date = toDate(value);
  if (!timeZone) return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/** Duration in whole minutes as "h:mm" ("8:27", "0:30", "-1:05"). */
export function formatDuration(totalMinutes: number): string {
  const rounded = Math.trunc(totalMinutes);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  return `${sign}${Math.floor(abs / 60)}:${pad2(abs % 60)}`;
}

/** Running timer as "hh:mm:ss" ("04:02:18"). Negative input (clock skew) shows as zero. */
export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}

/** "Friday, 27 November" / "Freitag, 27. November" / "e premte, 27 nëntor". */
export function formatWeekdayDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  const text = formatDateFns(toDate(value), PATTERNS[l].weekdayDayMonth, { locale: DATE_FNS_LOCALES[l] });
  return capitalise(text);
}

/** "27 November" / "27. November". */
export function formatDayMonth(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatDateFns(toDate(value), PATTERNS[l].dayMonth, { locale: DATE_FNS_LOCALES[l] });
}

/** "27 November 2026". */
export function formatDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatDateFns(toDate(value), PATTERNS[l].dayMonthYear, { locale: DATE_FNS_LOCALES[l] });
}

/** "27 Nov". */
export function formatShortDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatDateFns(toDate(value), PATTERNS[l].dayShortMonth, { locale: DATE_FNS_LOCALES[l] });
}

/** Two-letter weekday as used on the week strand ("Mo", "Tu" / "Mo", "Di" / "Hë", "Ma"). */
export function formatWeekdayShort(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return capitalise(formatDateFns(toDate(value), PATTERNS[l].weekdayShort, { locale: DATE_FNS_LOCALES[l] }));
}

/** Month heading ("November 2026"). */
export function formatMonth(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return capitalise(formatDateFns(toDate(value), 'LLLL yyyy', { locale: DATE_FNS_LOCALES[l] }));
}

export function isoWeekNumber(value: Date | string | number): number {
  return getISOWeek(toDate(value));
}

/** ISO week range ("23 – 29 Nov", or "30 Nov – 6 Dec" across months). */
export function formatWeekRange(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  const locale = DATE_FNS_LOCALES[l];
  const start = startOfISOWeek(toDate(value));
  const end = endOfISOWeek(toDate(value));
  const endText = formatDateFns(end, PATTERNS[l].dayShortMonth, { locale });
  const startText = isSameMonth(start, end)
    ? formatDateFns(start, l === 'de' ? 'd.' : 'd', { locale })
    : formatDateFns(start, PATTERNS[l].dayShortMonth, { locale });
  return `${startText} – ${endText}`;
}

/** ISO week label ("Week 48 · 23 – 29 Nov" / "KW 48 · 23. – 29. Nov."). */
export function formatWeekLabel(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return translate('common:format.weekLabel', {
    lng: l,
    week: isoWeekNumber(value),
    range: formatWeekRange(value, l),
  });
}

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}
