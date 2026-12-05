import { t as translate } from 'i18next';
import { CircleCheck, Circle, PencilLine, type LucideIcon } from 'lucide-react-native';

import type { StatusChipTone } from '@/components';
import { zonedIsoDate } from '@/features/hours/datetime';
import type { Language } from '@/i18n';
import { formatWeekdayShortDate, parseLocalDate, toIsoDate } from '@/i18n/format';

import type { SiteReportStatus } from './types';

/** A report can be written for today and the 7 days before (contract § 3). */
export const REPORT_DAYS_BACK = 7;

export type ReportState = SiteReportStatus | 'NOT_STARTED';

export interface ReportChip {
  label: string;
  tone: StatusChipTone;
  icon: LucideIcon;
}

const CHIPS: Record<ReportState, { tone: StatusChipTone; icon: LucideIcon }> = {
  NOT_STARTED: { tone: 'neutral', icon: Circle },
  DRAFT: { tone: 'warning', icon: PencilLine },
  SUBMITTED: { tone: 'success', icon: CircleCheck },
};

/** Status as an icon plus a label, never colour alone. */
export function reportChip(state: ReportState, language?: Language): ReportChip {
  const lng = language ? { lng: language } : {};
  return { ...CHIPS[state], label: translate(`siteReports:status.${state}`, lng) };
}

/** The days a new report can be for, newest first: today and the 7 before, in the employee's zone. */
export function reportDays(now: Date, timeZone?: string): string[] {
  const today = parseLocalDate(zonedIsoDate(now, timeZone));
  return Array.from({ length: REPORT_DAYS_BACK + 1 }, (_, back) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    return toIsoDate(day);
  });
}

/** "Today", "Yesterday", else "Fri, 27 Nov". */
export function dayLabel(isoDate: string, today: string, language?: Language): string {
  const lng = language ? { lng: language } : {};
  if (isoDate === today) return translate('siteReports:new.today', lng);
  const yesterday = parseLocalDate(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isoDate === toIsoDate(yesterday)) return translate('siteReports:new.yesterday', lng);
  return formatWeekdayShortDate(parseLocalDate(isoDate), language);
}

/** "Fri, 27 Nov" for a report's day, with "Today"/"Yesterday" in front where it applies. */
export function reportDateText(isoDate: string, today: string, language?: Language): string {
  const short = formatWeekdayShortDate(parseLocalDate(isoDate), language);
  const relative = dayLabel(isoDate, today, language);
  return relative === short ? short : `${relative} · ${short}`;
}
