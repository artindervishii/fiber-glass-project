import { getFixedT } from 'i18next';
import { CircleCheck, CircleX, Clock, type LucideIcon } from 'lucide-react-native';

import type { StatusChipTone } from '@/components';
import { formatDate, parseLocalDate } from '@/i18n/format';
import type { Language } from '@/i18n';

import { QUALIFICATION_STATUSES, type QualificationResponse, type QualificationStatus } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Expired first, then expiring soon, then valid; within a status the earliest expiry first, no expiry last. */
export function sortQualifications(items: readonly QualificationResponse[]): QualificationResponse[] {
  const rank = (status: QualificationStatus) => QUALIFICATION_STATUSES.indexOf(status);
  return [...items].sort((a, b) => {
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) return byStatus;
    if (a.expiresOn !== b.expiresOn) {
      if (!a.expiresOn) return 1;
      if (!b.expiresOn) return -1;
      return a.expiresOn < b.expiresOn ? -1 : 1;
    }
    return a.type.name.localeCompare(b.type.name);
  });
}

export interface QualificationChip {
  label: string;
  tone: StatusChipTone;
  icon: LucideIcon;
}

const CHIPS: Record<QualificationStatus, Omit<QualificationChip, 'label'>> = {
  EXPIRED: { tone: 'danger', icon: CircleX },
  EXPIRING_SOON: { tone: 'warning', icon: Clock },
  VALID: { tone: 'success', icon: CircleCheck },
};

export function qualificationChip(status: QualificationStatus, language?: Language): QualificationChip {
  const t = getFixedT(language ?? null, 'qualifications');
  return { ...CHIPS[status], label: t(`status.${status}`) };
}

/**
 * Whole days until `expiresOn`, negative once expired. The server sends it in the employee's time zone;
 * without it (older cache) it is counted from this phone's calendar day.
 */
export function daysUntilExpiry(item: QualificationResponse, today: Date = new Date()): number | null {
  if (item.daysUntilExpiry !== undefined) return item.daysUntilExpiry;
  if (!item.expiresOn) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((parseLocalDate(item.expiresOn).getTime() - start.getTime()) / DAY_MS);
}

export interface ExpiryText {
  /** "Expires 12 March 2027", "Expired 3 November 2026", "No expiry date". */
  date: string;
  /** "98 days left", "Expires today", "32 days ago"; absent without an expiry. */
  days?: string;
}

export function expiryText(
  item: QualificationResponse,
  { language, today }: { language?: Language; today?: Date } = {},
): ExpiryText {
  const t = getFixedT(language ?? null, 'qualifications');
  if (!item.expiresOn) return { date: t('expiry.none') };
  const date = formatDate(parseLocalDate(item.expiresOn), language);
  const days = daysUntilExpiry(item, today) ?? 0;
  if (days < 0) {
    return { date: t('expiry.expiredOn', { date }), days: t('expiry.daysAgo', { count: -days }) };
  }
  if (days === 0) return { date: t('expiry.expiresOn', { date }), days: t('expiry.today') };
  return { date: t('expiry.expiresOn', { date }), days: t('expiry.daysLeft', { count: days }) };
}

/** Counts for the Profile row: "1 expired · 2 expiring soon"; null when everything is valid. */
export function issuesCaption(items: readonly QualificationResponse[], language?: Language): string | null {
  const t = getFixedT(language ?? null, 'qualifications');
  const expired = items.filter((item) => item.status === 'EXPIRED').length;
  const expiring = items.filter((item) => item.status === 'EXPIRING_SOON').length;
  const parts = [
    expired > 0 ? t('summary.expired', { count: expired }) : null,
    expiring > 0 ? t('summary.expiring', { count: expiring }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}
