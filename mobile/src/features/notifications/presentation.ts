import { getFixedT } from 'i18next';
import {
  Award,
  CircleAlert,
  CircleCheck,
  CircleX,
  Megaphone,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Siren,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { zonedIsoDate } from '@/features/hours/datetime';
import { formatListDate } from '@/features/hours/presentation';
import { formatDateRange } from '@/features/leave/presentation';
import { isLeaveType } from '@/features/leave/types';
import type { Language } from '@/i18n';
import { formatShortDate, formatTime, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import type { ColorName } from '@/theme';

import type { AppNotification, NotificationPage } from './types';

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
 * Qualification reminders and safety briefings (phase 4). Their types join the generated `NotificationType`
 * once the schema is regenerated from the merged backend; until then they are matched as strings.
 */
function phase4Content(notification: AppNotification, language?: Language): NotificationContent | null {
  const type: string = notification.type;
  if (type === 'QUALIFICATION_EXPIRING' || type === 'QUALIFICATION_EXPIRED') {
    const t = getFixedT(language ?? null, 'qualifications');
    const expiring = type === 'QUALIFICATION_EXPIRING';
    const typeName = param(notification, 'typeName');
    const expiresOn = dateParam(notification, 'expiresOn');
    const date = expiresOn ? formatShortDate(parseLocalDate(expiresOn), language) : undefined;
    return {
      icon: Award,
      iconColor: expiring ? 'statusWarningText' : 'statusDangerText',
      title: t(expiring ? 'notification.EXPIRING' : 'notification.EXPIRED'),
      body:
        typeName && date
          ? t(expiring ? 'notification.bodyExpiring' : 'notification.bodyExpired', { typeName, date })
          : typeName,
    };
  }
  if (type === 'BRIEFING_ASSIGNED' || type === 'BRIEFING_REMINDER') {
    const t = getFixedT(language ?? null, 'briefings');
    const title = param(notification, 'title');
    const dueOn = dateParam(notification, 'dueOn');
    const date = dueOn ? formatShortDate(parseLocalDate(dueOn), language) : undefined;
    return {
      icon: ShieldAlert,
      iconColor: 'statusWarningText',
      title: t(type === 'BRIEFING_ASSIGNED' ? 'notification.ASSIGNED' : 'notification.REMINDER'),
      body: title && date ? t('notification.body', { title, date }) : title,
    };
  }
  return null;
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
  const phase4 = phase4Content(notification, language);
  if (phase4) return phase4;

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
        iconColor: 'textSecondary',
        title: notification.title ?? t('type.ANNOUNCEMENT.title'),
        body: joined([t('type.ANNOUNCEMENT.title'), notification.body]),
      };
    case 'TEAM_UPDATE':
      return {
        icon: Users,
        iconColor: 'textSecondary',
        title: notification.title ?? t('type.TEAM_UPDATE.title'),
        body: notification.body,
      };
    default:
      return {
        icon: Megaphone,
        iconColor: 'textSecondary',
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

export type Priority = NonNullable<AppNotification['priority']>;

export interface PriorityChip {
  label: string;
  tone: 'warning' | 'danger';
  icon: LucideIcon;
}

/** Chip for Important and Urgent announcements; Normal ones and system notifications show none. */
export function priorityChip(priority: Priority | undefined, language?: Language): PriorityChip | null {
  const t = getFixedT(language ?? null, 'notifications');
  if (priority === 'URGENT') return { label: t('priority.URGENT'), tone: 'danger', icon: Siren };
  if (priority === 'IMPORTANT') return { label: t('priority.IMPORTANT'), tone: 'warning', icon: CircleAlert };
  return null;
}

/** "You confirmed reading it today at 14:05." in the employee's time zone; the date when not today. */
export function confirmedCaption(
  confirmedAt: string,
  { timeZone, language, now = new Date() }: { timeZone?: string; language?: Language; now?: Date } = {},
): string {
  const t = getFixedT(language ?? null, 'notifications');
  const day = zonedIsoDate(confirmedAt, timeZone);
  const time = formatTime(confirmedAt, timeZone);
  return day === zonedIsoDate(now, timeZone)
    ? t('news.confirmedToday', { time })
    : t('news.confirmedOn', { date: formatListDate(parseLocalDate(day), language), time });
}

/** An Important announcement stays at the top of the centre until its `pinnedUntil`. */
export function isPinned(notification: AppNotification, now: Date = new Date()): boolean {
  return (
    notification.priority === 'IMPORTANT' &&
    notification.pinnedUntil !== undefined &&
    Date.parse(notification.pinnedUntil) > now.getTime()
  );
}

/**
 * The centre's Pinned group, newest first, from the pinned list and the loaded pages (a copy in the
 * pinned list wins), and the loaded pages without them, so nothing shows twice.
 */
export function splitPinned(
  items: readonly AppNotification[],
  pinnedItems: readonly AppNotification[],
  now: Date = new Date(),
): { pinned: AppNotification[]; rest: AppNotification[] } {
  const pinned = new Map<string, AppNotification>();
  for (const notification of [...pinnedItems, ...items]) {
    if (isPinned(notification, now) && !pinned.has(notification.id))
      pinned.set(notification.id, notification);
  }
  return {
    pinned: [...pinned.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    rest: items.filter((notification) => !pinned.has(notification.id)),
  };
}

/**
 * Home's urgent banner: the newest unread Urgent announcement and how many more are unread. Ones read
 * since the list loaded (on this phone) no longer count, and the server's total covers any beyond the page.
 * Announcements to teams arrive as TEAM_UPDATE, to everyone or to people as ANNOUNCEMENT; both open the
 * announcement, so the target tells them apart from other notifications.
 */
export function urgentBanner(
  page: NotificationPage | undefined,
): { latest: AppNotification; more: number } | null {
  if (!page) return null;
  const unread = page.items.filter(
    (notification) =>
      notification.target.screen === 'ANNOUNCEMENT' &&
      notification.priority === 'URGENT' &&
      !notification.readAt,
  );
  const latest = unread[0];
  if (!latest) return null;
  const notCounted = page.items.length - unread.length;
  return { latest, more: Math.max(unread.length, page.totalItems - notCounted) - 1 };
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
