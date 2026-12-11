import { Award, BellRing, ChartColumn, type LucideIcon, Scale } from 'lucide-react';
import type { Route } from 'next';
import { type Access, can, canForOthers } from '@/lib/auth/access';
import type { NavKey } from './navigation';

export type SubPageKey =
  'leaveBalances' | 'qualificationMatrix' | 'qualificationTypes' | 'systemAlerts' | 'exportHistory';

export interface SubPage {
  key: SubPageKey;
  /** The section the page sits in, named as the search result's hint. */
  parent: NavKey;
  href: Route;
  icon: LucideIcon;
  /** The same rule the page itself uses to show or deny (UI only; the backend checks every request). */
  visible: (access: Access) => boolean;
}

const route = (path: string) => path as Route;

/**
 * Pages inside a section that the sidebar does not list but people look for by name ("balances", "matrix"), so
 * global search can jump to them. Settings sections come from the Settings section list.
 */
export const SUB_PAGES: readonly SubPage[] = [
  {
    key: 'leaveBalances',
    parent: 'leave',
    href: route('/leave/balances'),
    icon: Scale,
    visible: (a) => canForOthers(a, 'leave.read'),
  },
  {
    key: 'qualificationMatrix',
    parent: 'qualifications',
    href: route('/qualifications/matrix'),
    icon: Award,
    visible: (a) => canForOthers(a, 'qualifications.read') || can(a, 'qualifications.manage'),
  },
  {
    key: 'qualificationTypes',
    parent: 'qualifications',
    href: route('/qualifications/types'),
    icon: Award,
    visible: (a) => can(a, 'qualifications.manage'),
  },
  {
    key: 'systemAlerts',
    parent: 'notifications',
    href: route('/notifications/alerts'),
    icon: BellRing,
    visible: (a) => a.canUseDashboard,
  },
  {
    key: 'exportHistory',
    parent: 'reports',
    href: route('/reports/exports'),
    icon: ChartColumn,
    visible: (a) =>
      canForOthers(a, 'timesheets.read') ||
      canForOthers(a, 'attendance.read') ||
      canForOthers(a, 'leave.read'),
  },
];

export function visibleSubPages(access: Access): SubPage[] {
  return SUB_PAGES.filter((page) => page.visible(access));
}
