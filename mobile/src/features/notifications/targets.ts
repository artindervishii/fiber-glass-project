import { isIsoDate } from '@/features/hours/period';

import { TARGET_SCREENS, type NotificationTarget } from './types';

/** Route a notification opens, in expo-router's object form. */
export type TargetRoute =
  | { pathname: '/' }
  | { pathname: '/notifications' }
  | { pathname: '/leave/[id]'; params: { id: string } }
  | { pathname: '/hours/day/[date]'; params: { date: string } }
  | { pathname: '/hours/corrections/[id]'; params: { id: string } }
  | { pathname: '/notifications/announcement/[id]'; params: { id: string } }
  | { pathname: '/profile/qualifications' }
  | { pathname: '/briefings/[id]'; params: { id: string } }
  | { pathname: '/briefings' };

/**
 * Phase-4 screens (contract: `QUALIFICATIONS` without an id, `BRIEFING` with the briefing id). They are not in
 * the generated `NotificationTarget` type until the schema is regenerated from the merged backend.
 */
const PHASE4_SCREENS = ['QUALIFICATIONS', 'BRIEFING'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Screen each notification is about. A target without the id or date it needs opens the notification
 * centre instead, so a malformed payload never leads to a broken screen.
 */
export function routeForTarget(target: NotificationTarget): TargetRoute {
  const id = target.id && UUID.test(target.id) ? target.id : undefined;
  const date = isIsoDate(target.date) ? target.date : undefined;
  const screen: string = target.screen;
  switch (screen) {
    case 'HOME':
      return { pathname: '/' };
    case 'LEAVE_REQUEST':
      return id ? { pathname: '/leave/[id]', params: { id } } : { pathname: '/notifications' };
    case 'DAY':
      return date ? { pathname: '/hours/day/[date]', params: { date } } : { pathname: '/notifications' };
    case 'TIME_CORRECTION':
      // The day shows the decision with its banner (and "Request again"); without a date, the request.
      if (date) return { pathname: '/hours/day/[date]', params: { date } };
      return id ? { pathname: '/hours/corrections/[id]', params: { id } } : { pathname: '/notifications' };
    case 'ANNOUNCEMENT':
      return id
        ? { pathname: '/notifications/announcement/[id]', params: { id } }
        : { pathname: '/notifications' };
    case 'QUALIFICATIONS':
      return { pathname: '/profile/qualifications' };
    case 'BRIEFING':
      return id ? { pathname: '/briefings/[id]', params: { id } } : { pathname: '/briefings' };
    default:
      return { pathname: '/notifications' };
  }
}

/**
 * Cached queries a notification about this screen makes stale: a leave decision changes the requests,
 * the balance and the days shown in the hours; a correction decision the corrections and the hours.
 */
export function queriesForTarget(
  screen: NotificationTarget['screen'] | undefined,
): readonly (readonly string[])[] {
  const key: string | undefined = screen;
  switch (key) {
    case 'LEAVE_REQUEST':
      return [['leave'], ['timesheets']];
    case 'TIME_CORRECTION':
      return [['corrections'], ['timesheets']];
    case 'QUALIFICATIONS':
      return [['qualifications']];
    case 'BRIEFING':
      return [['briefings']];
    default:
      return [];
  }
}

/** Attendance's own local notifications (and their Break/Resume/Stop actions): Home handles their taps. */
export function isAttendanceNotification(data: unknown): boolean {
  return (
    Boolean(data) && typeof data === 'object' && (data as Record<string, unknown>).source === 'attendance'
  );
}

/** Reads the target and notification id from a push payload's `data`; null when it carries none. */
export function parsePushData(data: unknown): { notificationId?: string; target: NotificationTarget } | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const screen = record.screen;
  const known: readonly string[] = [...TARGET_SCREENS, ...PHASE4_SCREENS];
  if (typeof screen !== 'string' || !known.includes(screen)) return null;
  const target: NotificationTarget = { screen: screen as NotificationTarget['screen'] };
  if (typeof record.id === 'string') target.id = record.id;
  if (typeof record.date === 'string') target.date = record.date;
  const notificationId =
    typeof record.notificationId === 'string' && UUID.test(record.notificationId)
      ? record.notificationId
      : undefined;
  return { ...(notificationId ? { notificationId } : {}), target };
}
