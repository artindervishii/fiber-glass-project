import type { Route } from 'next';
import type { DashboardOverview } from '../teams/api';
import type { WeekReviewOverview } from '../working-hours/api';

export type AttentionKey =
  'missingClockOuts' | 'attendanceReviews' | 'pendingCorrections' | 'pendingLeave' | 'readyToApprove';

export interface AttentionItem {
  key: AttentionKey;
  count: number;
  tone: 'danger' | 'warning' | 'neutral';
  href: Route;
}

/** Last week's review figures, for the "weeks ready to approve" item. */
export interface LastWeek {
  weekStart: string;
  overview: WeekReviewOverview;
}

/**
 * The open items worth acting on today, most urgent first, each with the backend's count and where it is handled.
 * A part the caller may not see is absent from the overview and so never listed; an item with nothing open is
 * left out.
 */
export function attentionItems(
  overview:
    | Pick<
        DashboardOverview,
        'missingClockOuts' | 'attendanceReviews' | 'pendingCorrections' | 'pendingLeaveRequests'
      >
    | undefined,
  lastWeek: LastWeek | undefined,
): AttentionItem[] {
  const items: AttentionItem[] = [
    {
      key: 'missingClockOuts',
      count: overview?.missingClockOuts ?? 0,
      tone: 'danger',
      href: '/attendance?show=missing' as Route,
    },
    {
      key: 'attendanceReviews',
      count: overview?.attendanceReviews ?? 0,
      tone: 'warning',
      href: '/attendance' as Route,
    },
    {
      key: 'pendingCorrections',
      count: overview?.pendingCorrections ?? 0,
      tone: 'warning',
      href: '/time-corrections' as Route,
    },
    {
      key: 'pendingLeave',
      count: overview?.pendingLeaveRequests ?? 0,
      tone: 'warning',
      href: '/leave' as Route,
    },
    {
      key: 'readyToApprove',
      count: lastWeek?.overview.readyToApprove ?? 0,
      tone: 'neutral',
      href: lastWeek
        ? (`/working-hours?week=${encodeURIComponent(lastWeek.weekStart)}` as Route)
        : ('/working-hours' as Route),
    },
  ];
  return items.filter((item) => item.count > 0);
}
