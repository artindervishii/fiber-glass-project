import { getFixedT } from 'i18next';
import {
  CircleCheck,
  CircleX,
  Megaphone,
  Pencil,
  RefreshCw,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { formatDateRange } from '@/features/leave/presentation';
import { isLeaveType } from '@/features/leave/types';
import type { Language } from '@/i18n';
import { formatShortDate, formatTime, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import type { ColorName } from '@/theme';

import type { AppNotification } from './types';

export interface NotificationContent {
  icon: LucideIcon;
  iconColor: ColorName;
  title: string;
  body?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function param(notification: AppNotification, key: string): string | undefined {
  const value = (notification.params as Record<string, unknown> | undefined)?.[key];
  if (typeof value === 'string' && value.trim()) return value;
  if (typeof value === 'number') return String(value);
  return undefined;
}

function dateParam(notification: AppNotification, key: string): string | undefined {
  const value = param(notification, key);
  return value && ISO_DATE.test(value) ? value : undefined;
}

function joined(parts: (string | undefined)[]): string | undefined {
  const text = parts.filter(Boolean).join(' · ');
  return text || undefined;
}

/**
 * Localized text of a notification. System notifications carry only their type and safe params; the
 * app writes the sentence. Announcements and team updates bring their own title and body.
 */
export function notificationContent(notification: AppNotification, language?: Language): NotificationContent {
  const t = getFixedT(language ?? null, ['notifications', 'leave']);
  const start = dateParam(notification, 'startDate');
  const end = dateParam(notification, 'endDate') ?? start;
  const leaveDates = start && end ? formatDateRange(start, end, { language }) : undefined;
  const days = param(notification, 'workingDays');
  const name = param(notification, 'reviewerName');
  const leaveType = param(notification, 'leaveType');
  const day = dateParam(notification, 'date');
  const dayText = day ? formatWeekdayShortDate(parseLocalDate(day), language) : undefined;

  switch (notification.type) {
    case 'LEAVE_APPROVED':
      return {
        icon: CircleCheck,
        iconColor: 'statusSuccessText',
        title: t('type.LEAVE_APPROVED.title'),
        body: joined([
          leaveDates,
          days ? t('workingDays', { count: Number(days) }) : undefined,
          name ? t('approvedBy', { name }) : undefined,
        ]),
      };
    case 'LEAVE_REJECTED':
      return {
        icon: CircleX,
        iconColor: 'statusDangerText',
        title: t('type.LEAVE_REJECTED.title'),
        body: joined([
          leaveDates,
          isLeaveType(leaveType) ? t(`leave:type.${leaveType}`) : undefined,
          t('type.LEAVE_REJECTED.body'),
        ]),
      };
    case 'CORRECTION_APPROVED':
      return {
        icon: Pencil,
        iconColor: 'statusSuccessText',
        title: t('type.CORRECTION_APPROVED.title'),
        body: joined([dayText, t('type.CORRECTION_APPROVED.body')]),
      };
    case 'CORRECTION_REJECTED':
      return {
        icon: CircleX,
        iconColor: 'statusDangerText',
        title: t('type.CORRECTION_REJECTED.title'),
        body: joined([dayText, t('type.CORRECTION_REJECTED.body')]),
      };
    case 'MISSED_CLOCK_OUT':
      return {
        icon: TriangleAlert,
        iconColor: 'statusDangerText',
        title: t('type.MISSED_CLOCK_OUT.title'),
        body: dayText
          ? t('type.MISSED_CLOCK_OUT.body', { date: dayText })
          : t('type.MISSED_CLOCK_OUT.bodyNoDate'),
      };
    case 'SYNC_PROBLEM': {
      const count = Number(param(notification, 'count') ?? 1);
      return {
        icon: RefreshCw,
        iconColor: 'statusWarningText',
        title: t('type.SYNC_PROBLEM.title'),
        body: t('type.SYNC_PROBLEM.body', { count }),
      };
    }
    case 'ANNOUNCEMENT':
      return {
        icon: Megaphone,
        iconColor: 'textAccent',
        title: notification.title ?? t('type.ANNOUNCEMENT.title'),
        body: joined([t('type.ANNOUNCEMENT.title'), notification.body]),
      };
    case 'TEAM_UPDATE':
      return {
        icon: Users,
        iconColor: 'textAccent',
        title: notification.title ?? t('type.TEAM_UPDATE.title'),
        body: notification.body,
      };
    default:
      return {
        icon: Megaphone,
        iconColor: 'textAccent',
        title: notification.title ?? '',
        body: notification.body,
      };
  }
}

export type NotificationGroup = 'today' | 'yesterday' | 'earlier';

/** Calendar day of an instant on this phone ("2026-11-30"). */
function localDay(instant: string | Date): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function groupOf(createdAt: string, now: Date = new Date()): NotificationGroup {
  const day = localDay(createdAt);
  if (day === localDay(now)) return 'today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return day === localDay(yesterday) ? 'yesterday' : 'earlier';
}

/** Today and yesterday show the time, older ones the date ("18 Jun"). */
export function timeLabel(createdAt: string, group: NotificationGroup, language?: Language): string {
  return group === 'earlier' ? formatShortDate(new Date(createdAt), language) : formatTime(createdAt);
}

/** Notifications split into Today / Yesterday / Earlier, keeping the server's order inside each. */
export function groupNotifications(
  notifications: readonly AppNotification[],
  now: Date = new Date(),
): { group: NotificationGroup; items: AppNotification[] }[] {
  const order: NotificationGroup[] = ['today', 'yesterday', 'earlier'];
  const buckets = new Map<NotificationGroup, AppNotification[]>();
  for (const notification of notifications) {
    const group = groupOf(notification.createdAt, now);
    buckets.set(group, [...(buckets.get(group) ?? []), notification]);
  }
  return order
    .filter((group) => buckets.has(group))
    .map((group) => ({ group, items: buckets.get(group) ?? [] }));
}
