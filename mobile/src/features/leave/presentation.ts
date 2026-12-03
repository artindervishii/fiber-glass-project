import { t as translate } from 'i18next';
import { Calendar, CalendarX, Plus, Sparkles, type LucideIcon } from 'lucide-react-native';

import type { Language } from '@/i18n';
import { zonedIsoDate } from '@/features/hours/datetime';
import { formatListDate } from '@/features/hours/presentation';
import { formatTime, formatWeekdayShort, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import type { ColorName } from '@/theme';

import type { LeaveRequest, LeaveType } from './types';

function dayOnly(date: Date, language?: Language): string {
  return language === 'de' ? `${date.getDate()}.` : String(date.getDate());
}

/**
 * Leave dates as drawn: "Fri, 4 Dec" for one day, "23 – 31 Dec" within a month, "30 Nov – 2 Dec"
 * across months; `withYear` appends the (end) year ("23 – 31 Dec 2026").
 */
export function formatDateRange(
  startIso: string,
  endIso: string,
  { withYear = false, language }: { withYear?: boolean; language?: Language } = {},
): string {
  const start = parseLocalDate(startIso);
  const end = parseLocalDate(endIso);
  const year = withYear ? ` ${endIso.slice(0, 4)}` : '';
  if (startIso === endIso) {
    // Albanian lists write the month out: "Pre, 4 dhjetor".
    const single =
      language === 'sq'
        ? `${formatWeekdayShort(start, language)}, ${formatListDate(start, language)}`
        : formatWeekdayShortDate(start, language);
    return `${single}${year}`;
  }
  const sameMonth = startIso.slice(0, 7) === endIso.slice(0, 7);
  const sameYear = startIso.slice(0, 4) === endIso.slice(0, 4);
  const from = sameMonth ? dayOnly(start, language) : formatListDate(start, language);
  const fromYear = withYear && !sameYear ? ` ${startIso.slice(0, 4)}` : '';
  return `${from}${fromYear} – ${formatListDate(end, language)}${year}`;
}

/** Row caption: "23 – 31 Dec · 6 days". */
export function leaveRowCaption(
  request: Pick<LeaveRequest, 'startDate' | 'endDate' | 'workingDays'>,
  language?: Language,
): string {
  return `${formatDateRange(request.startDate, request.endDate, { language })} · ${translate(
    'leave:daysCount',
    {
      count: request.workingDays,
    },
  )}`;
}

/** Pending and approved leave that has not ended yet, soonest first. */
export function upcomingRequests(requests: readonly LeaveRequest[], todayIso: string): LeaveRequest[] {
  return requests
    .filter((r) => (r.status === 'PENDING' || r.status === 'APPROVED') && r.endDate >= todayIso)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Everything else (past, rejected, cancelled), most recent first. */
export function historyRequests(requests: readonly LeaveRequest[], todayIso: string): LeaveRequest[] {
  const upcoming = new Set(upcomingRequests(requests, todayIso).map((r) => r.id));
  return requests.filter((r) => !upcoming.has(r.id)).sort((a, b) => b.startDate.localeCompare(a.startDate));
}

/** Icon tile of a leave type on the details screen (calendar in accent; sick leave a red cross). */
export function leaveTypeIcon(type: LeaveType): {
  icon: LucideIcon;
  background: ColorName;
  color: ColorName;
} {
  switch (type) {
    case 'SICK':
      return { icon: Plus, background: 'statusDangerSubtle', color: 'statusDangerText' };
    case 'UNPAID':
      return { icon: CalendarX, background: 'surfaceSunken', color: 'textSecondary' };
    case 'OTHER':
      return { icon: Sparkles, background: 'surfaceSunken', color: 'textSecondary' };
    default:
      return { icon: Calendar, background: 'accentSubtle', color: 'textAccent' };
  }
}

/**
 * "Sent to Markus Vogel today at 18:41." under "Certificate received": when the newest document arrived,
 * in the employee's time zone, and who reviews the request (field/certificate-added).
 */
export function certificateSentCaption(
  uploadedAt: string,
  reviewer: string | undefined,
  { timeZone, language, now = new Date() }: { timeZone?: string; language?: Language; now?: Date } = {},
): string {
  const day = zonedIsoDate(uploadedAt, timeZone);
  const time = formatTime(uploadedAt, timeZone);
  const today = day === zonedIsoDate(now, timeZone);
  const date = formatListDate(parseLocalDate(day), language);
  if (reviewer) {
    return today
      ? translate('leave:certificate.sentToday', { name: reviewer, time })
      : translate('leave:certificate.sentOn', { name: reviewer, date, time });
  }
  return today
    ? translate('leave:certificate.sentTodayNoName', { time })
    : translate('leave:certificate.sentOnNoName', { date, time });
}

/** The document handed in last; the caption and Retake are about it. */
export function newestDocument<T extends { uploadedAt: string }>(documents: readonly T[]): T | undefined {
  return documents.reduce<T | undefined>(
    (newest, document) => (!newest || document.uploadedAt > newest.uploadedAt ? document : newest),
    undefined,
  );
}
