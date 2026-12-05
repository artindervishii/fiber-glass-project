import {
  Award,
  Calendar,
  CalendarCheck,
  ChartColumn,
  ClipboardCheck,
  Clock,
  History,
  LayoutGrid,
  type LucideIcon,
  Map,
  Megaphone,
  NotebookPen,
  Settings,
  ShieldCheck,
  Table,
  Users,
  UsersRound,
} from 'lucide-react';
import type { Route } from 'next';
import type { components } from '@/api/schema';
import { type Access, can, canForOthers } from '@/lib/auth/access';

export type DashboardOverview = components['schemas']['DashboardOverviewResponse'];

export type NavGroupKey = 'overview' | 'workforce' | 'operations' | 'administration';
export type NavKey =
  | 'dashboard'
  | 'attendance'
  | 'employees'
  | 'teams'
  | 'workingHours'
  | 'corrections'
  | 'leave'
  | 'leaveCalendar'
  | 'qualifications'
  | 'safetyBriefings'
  | 'projects'
  | 'siteReports'
  | 'notifications'
  | 'reports'
  | 'audit'
  | 'settings';

export interface NavItem {
  key: NavKey;
  /** Section routes; the pages behind them belong to the feature sessions that build each section. */
  href: Route;
  icon: LucideIcon;
  /** Whether the account may open the section (UI only; the backend checks every request). */
  visible: (access: Access) => boolean;
  /** Waiting decisions shown as the warning counter. */
  counter?: (overview: DashboardOverview) => number | undefined;
}

export interface NavGroup {
  key: NavGroupKey;
  items: readonly NavItem[];
}

const route = (path: string) => path as Route;

/** The sidebar as drawn (shell-and-navigation handoff), plus the phase-4 compliance sections. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    key: 'overview',
    items: [
      { key: 'dashboard', href: route('/'), icon: LayoutGrid, visible: (a) => a.canUseDashboard },
      {
        key: 'attendance',
        href: route('/attendance'),
        icon: Clock,
        visible: (a) => canForOthers(a, 'attendance.read'),
      },
    ],
  },
  {
    key: 'workforce',
    items: [
      {
        key: 'employees',
        href: route('/employees'),
        icon: Users,
        visible: (a) => canForOthers(a, 'employees.read') || can(a, 'employees.manage'),
      },
      {
        key: 'teams',
        href: route('/teams'),
        icon: UsersRound,
        visible: (a) => can(a, 'teams.manage') || canForOthers(a, 'employees.read'),
      },
      {
        key: 'workingHours',
        href: route('/working-hours'),
        icon: Table,
        visible: (a) => canForOthers(a, 'timesheets.read'),
      },
      {
        key: 'corrections',
        href: route('/time-corrections'),
        icon: History,
        visible: (a) => canForOthers(a, 'corrections.read') || can(a, 'corrections.approve'),
        counter: (o) => o.pendingCorrections,
      },
      {
        key: 'leave',
        href: route('/leave'),
        icon: CalendarCheck,
        visible: (a) =>
          canForOthers(a, 'leave.read') || can(a, 'leave.approve') || can(a, 'leave.balances.manage'),
        counter: (o) => o.pendingLeaveRequests,
      },
      {
        key: 'leaveCalendar',
        href: route('/leave-calendar'),
        icon: Calendar,
        visible: (a) => canForOthers(a, 'leave.read'),
      },
      {
        key: 'qualifications',
        href: route('/qualifications'),
        icon: Award,
        visible: (a) => canForOthers(a, 'qualifications.read') || can(a, 'qualifications.manage'),
      },
      {
        key: 'safetyBriefings',
        href: route('/safety-briefings'),
        icon: ClipboardCheck,
        visible: (a) => canForOthers(a, 'briefings.read') || can(a, 'briefings.manage'),
      },
    ],
  },
  {
    key: 'operations',
    items: [
      { key: 'projects', href: route('/projects'), icon: Map, visible: (a) => can(a, 'projects.manage') },
      {
        key: 'siteReports',
        href: route('/site-reports'),
        icon: NotebookPen,
        visible: (a) => can(a, 'sitereports.read'),
      },
      {
        key: 'notifications',
        href: route('/notifications'),
        icon: Megaphone,
        visible: (a) => can(a, 'announcements.publish'),
      },
    ],
  },
  {
    key: 'administration',
    items: [
      {
        key: 'reports',
        href: route('/reports'),
        icon: ChartColumn,
        visible: (a) =>
          canForOthers(a, 'timesheets.read') ||
          canForOthers(a, 'attendance.read') ||
          canForOthers(a, 'leave.read'),
      },
      { key: 'audit', href: route('/audit-log'), icon: ShieldCheck, visible: (a) => can(a, 'audit.read') },
      {
        key: 'settings',
        href: route('/settings'),
        icon: Settings,
        visible: (a) => can(a, 'settings.manage') || can(a, 'schedules.manage') || can(a, 'roles.manage'),
      },
    ],
  },
];

/** The groups and sections this account may open; groups without a visible section are left out. */
export function visibleNavigation(access: Access, groups: readonly NavGroup[] = NAV_GROUPS): NavGroup[] {
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.visible(access)) }))
    .filter((group) => group.items.length > 0);
}

function matchesPath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The section a path belongs to (the longest matching route), with its group. */
export function activeNavItem(
  pathname: string,
  groups: readonly NavGroup[],
): { group: NavGroup; item: NavItem } | undefined {
  let best: { group: NavGroup; item: NavItem } | undefined;
  for (const group of groups) {
    for (const item of group.items) {
      if (!matchesPath(pathname, item.href)) continue;
      if (!best || item.href.length > best.item.href.length) best = { group, item };
    }
  }
  return best;
}

/** Whether the overview endpoint has counts this account's sidebar shows. */
export function needsNavCounters(access: Access): boolean {
  return can(access, 'corrections.approve') || can(access, 'leave.approve');
}
