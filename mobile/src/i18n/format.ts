import {
  endOfISOWeek,
  format as formatDateFns,
  getISOWeek,
  isSameMonth,
  isSameYear,
  startOfISOWeek,
  type Locale,
} from 'date-fns';
import { de } from 'date-fns/locale/de';
import { enGB } from 'date-fns/locale/en-GB';
import { sq } from 'date-fns/locale/sq';
import i18next, { t as translate } from 'i18next';

import { isLanguage, type Language } from './resources';

const DATE_FNS_LOCALES: Record<Language, Locale> = { en: enGB, de, sq };

/**
 * date-fns patterns per language, matching the drawn screens:
 * en "Friday, 27 November" · "Fri, 27 Nov" · "KW 48 · 23 – 29 Nov";
 * de "Freitag, 27. November" · "Fr., 27. Nov." · "KW 48 · 23. – 29. Nov.";
 * sq "E premte, 27 nëntor" · "Pre, 27 nën" · "Java 48 · 23 – 29 nëntor" (lower-case months, see `SQ`).
 */
const PATTERNS: Record<
  Language,
  {
    weekdayDayMonth: string;
    weekdayShortDayMonth: string;
    dayMonth: string;
    dayMonthYear: string;
    dayShortMonth: string;
    rangeDay: string;
    rangeEnd: string;
  }
> = {
  en: {
    weekdayDayMonth: 'EEEE, d MMMM',
    weekdayShortDayMonth: 'EEE, d MMM',
    dayMonth: 'd MMMM',
    dayMonthYear: 'd MMMM yyyy',
    dayShortMonth: 'd MMM',
    rangeDay: 'd',
    rangeEnd: 'd MMM',
  },
  de: {
    weekdayDayMonth: 'EEEE, d. MMMM',
    weekdayShortDayMonth: 'EEE, d. MMM',
    dayMonth: 'd. MMMM',
    dayMonthYear: 'd. MMMM yyyy',
    dayShortMonth: 'd. MMM',
    rangeDay: 'd.',
    rangeEnd: 'd. MMM',
  },
  sq: {
    weekdayDayMonth: 'EEEE, d MMMM',
    weekdayShortDayMonth: 'EEE, d MMM',
    dayMonth: 'd MMMM',
    dayMonthYear: 'd MMMM yyyy',
    dayShortMonth: 'd MMM',
    rangeDay: 'd',
    rangeEnd: 'd MMMM',
  },
};

/** Weekday labels on the week strand and timesheet rows, Monday first, as drawn per language. */
const WEEKDAYS_SHORT: Record<Language, readonly string[]> = {
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  sq: ['Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht', 'Die'],
};

/** Short day names for schedules ("Mon – Fri"), Monday first. */
const DAYS_SHORT: Record<Language, readonly string[]> = {
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  sq: ['Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht', 'Die'],
};

const WEEK_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
export type WeekdayName = (typeof WEEK_ORDER)[number];

/** Albanian full weekday names as written in the design ("e premte"); date-fns omits the article. */
const SQ_WEEKDAYS = ['e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë', 'e diel'];

function lang(language?: Language): Language {
  if (language) return language;
  return isLanguage(i18next.language) ? i18next.language : 'en';
}

function toDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Monday = 0 … Sunday = 6. */
function isoWeekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function formatIn(date: Date, l: Language, pattern: string): string {
  const text = formatDateFns(date, pattern, { locale: DATE_FNS_LOCALES[l] });
  // Albanian month and day names are lower case in running text.
  return l === 'sq' ? text.toLocaleLowerCase('sq') : text;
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

/** Home header date: "Friday, 27 November" / "Freitag, 27. November" / "E premte, 27 nëntor". */
export function formatWeekdayDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  const date = toDate(value);
  if (l === 'sq') {
    return capitalise(`${SQ_WEEKDAYS[isoWeekdayIndex(date)]}, ${formatIn(date, l, PATTERNS.sq.dayMonth)}`);
  }
  return capitalise(formatIn(date, l, PATTERNS[l].weekdayDayMonth));
}

/** Short weekday date: "Fri, 27 Nov" / "Fr., 27. Nov." / "Pre, 27 nën". */
export function formatWeekdayShortDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  const date = toDate(value);
  if (l === 'sq')
    return `${WEEKDAYS_SHORT.sq[isoWeekdayIndex(date)]}, ${formatIn(date, l, PATTERNS.sq.dayShortMonth)}`;
  return formatIn(date, l, PATTERNS[l].weekdayShortDayMonth);
}

/** "27 November" / "27. November" / "27 nëntor". */
export function formatDayMonth(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatIn(toDate(value), l, PATTERNS[l].dayMonth);
}

/** "27 November 2026". */
export function formatDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatIn(toDate(value), l, PATTERNS[l].dayMonthYear);
}

/** "27 Nov" / "27. Nov." / "27 nën". */
export function formatShortDate(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return formatIn(toDate(value), l, PATTERNS[l].dayShortMonth);
}

/** Weekday label as drawn on the strand and rows ("Mo" / "Di" / "Hën"). */
export function formatWeekdayShort(value: Date | string | number, language?: Language): string {
  return WEEKDAYS_SHORT[lang(language)][isoWeekdayIndex(toDate(value))] ?? '';
}

/** Month heading ("November 2026" / "nëntor 2026" capitalised as a heading). */
export function formatMonth(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return capitalise(formatIn(toDate(value), l, 'LLLL yyyy'));
}

export function isoWeekNumber(value: Date | string | number): number {
  return getISOWeek(toDate(value));
}

/** ISO week range: "23 – 29 Nov" / "23. – 29. Nov." / "23 – 29 nëntor"; across months "30 Nov – 6 Dec". */
export function formatWeekRange(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  const start = startOfISOWeek(toDate(value));
  const end = endOfISOWeek(toDate(value));
  if (isSameMonth(start, end)) {
    return `${formatIn(start, l, PATTERNS[l].rangeDay)} – ${formatIn(end, l, PATTERNS[l].rangeEnd)}`;
  }
  // Across months both ends name their month; short names keep Albanian on one line at 360 dp
  // ("30 nën – 6 dhj", handoff 3), where the long names ("30 nëntor – 6 dhjetor") were cut off.
  const pattern = l === 'sq' ? PATTERNS.sq.dayShortMonth : PATTERNS[l].rangeEnd;
  return `${formatIn(start, l, pattern)} – ${formatIn(end, l, pattern)}`;
}

/**
 * A date range as a heading: "14 – 18 Dec 2026" / "14. – 18. Dez. 2026" / "14 – 18 dhjetor 2026";
 * across months "30 Nov – 6 Dec 2026"; across years "29 Dec 2026 – 12 Feb 2027"; one day "14 December 2026".
 */
export function formatDayRange(
  from: Date | string | number,
  to: Date | string | number,
  language?: Language,
): string {
  const l = lang(language);
  const start = toDate(from);
  const end = toDate(to);
  if (start.toDateString() === end.toDateString()) return formatDate(start, l);
  const endText = `${formatIn(end, l, PATTERNS[l].rangeEnd)} ${end.getFullYear()}`;
  if (!isSameYear(start, end)) {
    return `${formatIn(start, l, PATTERNS[l].rangeEnd)} ${start.getFullYear()} – ${endText}`;
  }
  const pattern = isSameMonth(start, end) ? PATTERNS[l].rangeDay : PATTERNS[l].rangeEnd;
  return `${formatIn(start, l, pattern)} – ${endText}`;
}

/** ISO week label as on the Hours screen: "KW 48 · 23 – 29 Nov" / "Java 48 · 23 – 29 nëntor". */
export function formatWeekLabel(value: Date | string | number, language?: Language): string {
  const l = lang(language);
  return translate('common:format.weekLabel', {
    lng: l,
    week: isoWeekNumber(value),
    range: formatWeekRange(value, l),
  });
}

/**
 * Work days of a schedule: a run of three or more days becomes a range ("Mon – Fri"), anything else a
 * list ("Mon, Wed, Fri").
 */
export function formatWorkDays(days: readonly WeekdayName[], language?: Language): string {
  const l = lang(language);
  const indexes = [...new Set(days.map((d) => WEEK_ORDER.indexOf(d)).filter((i) => i >= 0))].sort(
    (a, b) => a - b,
  );
  if (indexes.length === 0) return '';
  const names = DAYS_SHORT[l];
  const first = indexes[0] as number;
  const last = indexes[indexes.length - 1] as number;
  const consecutive = last - first === indexes.length - 1;
  if (consecutive && indexes.length >= 3) return `${names[first]} – ${names[last]}`;
  return indexes.map((i) => names[i]).join(', ');
}
