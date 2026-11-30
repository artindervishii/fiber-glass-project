import { t as translate } from 'i18next';

import type { Language } from '@/i18n';
import { formatShortDate, formatTime, parseLocalDate, toIsoDate } from '@/i18n/format';

/** Calendar day ("2026-11-30") of an instant in `timeZone` (device zone when absent). */
export function zonedIsoDate(instant: string | number | Date, timeZone?: string): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (!timeZone) return toIsoDate(date);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** "20 Nov 2026" / "20. Nov. 2026" / "20 nën 2026". */
export function formatShortDateYear(isoDate: string, language?: Language): string {
  return `${formatShortDate(parseLocalDate(isoDate), language)} ${isoDate.slice(0, 4)}`;
}

/** "Today, 07:31", "Yesterday, 17:02" or "20 Nov 2026, 17:42" in the current language. */
export function formatDateTime(
  instant: string,
  { timeZone, now = new Date(), language }: { timeZone?: string; now?: Date; language?: Language } = {},
): string {
  const time = formatTime(instant, timeZone);
  const day = zonedIsoDate(instant, timeZone);
  const lng = language ? { lng: language } : {};
  if (day === zonedIsoDate(now, timeZone)) return translate('hours:time.today', { time, ...lng });
  if (day === zonedIsoDate(now.getTime() - 24 * 60 * 60 * 1000, timeZone)) {
    return translate('hours:time.yesterday', { time, ...lng });
  }
  return translate('hours:time.dateTime', { date: formatShortDateYear(day, language), time, ...lng });
}
