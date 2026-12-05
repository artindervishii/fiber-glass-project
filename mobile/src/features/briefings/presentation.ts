import { getFixedT } from 'i18next';
import { CircleAlert, CircleCheck, Clock, type LucideIcon } from 'lucide-react-native';

import type { StatusChipTone } from '@/components';
import { formatShortDateYear, zonedIsoDate } from '@/features/hours/datetime';
import type { Language } from '@/i18n';
import { formatShortDate, formatTime, parseLocalDate } from '@/i18n/format';

import type { MyBriefingResponse } from './types';

export interface BriefingChip {
  label: string;
  tone: StatusChipTone;
  icon: LucideIcon;
}

type BriefingState = Pick<MyBriefingResponse, 'status' | 'overdue'>;

/** Confirmed (green), overdue (red) or to confirm (amber), always with an icon and a label. */
export function briefingChip(briefing: BriefingState, language?: Language): BriefingChip {
  const t = getFixedT(language ?? null, 'briefings');
  if (briefing.status === 'CONFIRMED')
    return { label: t('status.CONFIRMED'), tone: 'success', icon: CircleCheck };
  if (briefing.overdue) return { label: t('status.OVERDUE'), tone: 'danger', icon: CircleAlert };
  return { label: t('status.PENDING'), tone: 'warning', icon: Clock };
}

/** "Confirmed today at 14:05" / "Confirmed on 4 Dec 2026 at 14:05", in the employee's time zone. */
export function confirmedText(
  confirmedAt: string,
  { language, timeZone, now = new Date() }: { language?: Language; timeZone?: string; now?: Date } = {},
): string {
  const t = getFixedT(language ?? null, 'briefings');
  const time = formatTime(confirmedAt, timeZone);
  const day = zonedIsoDate(confirmedAt, timeZone);
  return day === zonedIsoDate(now, timeZone)
    ? t('date.confirmedToday', { time })
    : t('date.confirmedOn', { date: formatShortDateYear(day, language), time });
}

/** "Due 12 Dec", "Was due 3 Dec", "Confirmed on 4 Dec 2026 at 14:05". */
export function briefingDateLine(
  briefing: Pick<MyBriefingResponse, 'status' | 'overdue' | 'dueOn' | 'confirmedAt'>,
  { language, timeZone, now }: { language?: Language; timeZone?: string; now?: Date } = {},
): string {
  const t = getFixedT(language ?? null, 'briefings');
  if (briefing.status === 'CONFIRMED' && briefing.confirmedAt) {
    return confirmedText(briefing.confirmedAt, { language, timeZone, now });
  }
  const due = formatShortDate(parseLocalDate(briefing.dueOn), language);
  return briefing.overdue ? t('date.wasDue', { date: due }) : t('date.due', { date: due });
}

/** Pending briefings, the most urgent first: overdue, then by due date. */
export function pendingBriefings(items: readonly MyBriefingResponse[]): MyBriefingResponse[] {
  return items
    .filter((item) => item.status === 'PENDING')
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0;
    });
}

/** Confirmed briefings, the latest confirmation first. */
export function confirmedBriefings(items: readonly MyBriefingResponse[]): MyBriefingResponse[] {
  return items
    .filter((item) => item.status === 'CONFIRMED')
    .sort((a, b) => (b.confirmedAt ?? b.publishedAt).localeCompare(a.confirmedAt ?? a.publishedAt));
}

/** Digits and a leading "+" for the dialler ("+49 341 1234-56" → "+49341123456"). */
export function dialNumber(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 3) return null;
  return `${trimmed.startsWith('+') ? '+' : ''}${digits}`;
}
