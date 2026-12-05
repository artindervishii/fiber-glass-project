import type { Route } from 'next';
import { recordRoutes } from '@/lib/routes/records';

export const PROFILE_TABS = [
  'overview',
  'attendance',
  'hours',
  'leave',
  'corrections',
  'documents',
  'qualifications',
  'activity',
] as const;

export type ProfileTab = (typeof PROFILE_TABS)[number];

/**
 * The permissions (any of them, for other employees' records) that make a tab worth showing. The backend checks
 * every request itself; a tab without them would only show "no permission".
 */
export const TAB_PERMISSIONS: Record<ProfileTab, readonly string[]> = {
  overview: [],
  attendance: ['attendance.read'],
  hours: ['timesheets.read'],
  leave: ['leave.read'],
  corrections: ['corrections.read'],
  documents: ['employees.read', 'documents.medical.read'],
  qualifications: ['qualifications.read'],
  activity: ['employees.read'],
};

export function profileTabHref(employeeId: string, tab: ProfileTab): Route {
  const base = recordRoutes.employee(employeeId);
  return (tab === 'overview' ? base : `${base}/${tab}`) as Route;
}

/** The tab a path belongs to: `/employees/{id}/leave` → leave; the profile itself → overview. */
export function activeProfileTab(pathname: string, employeeId: string): ProfileTab {
  const base = recordRoutes.employee(employeeId);
  const rest = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\//, '') : '';
  const segment = rest.split('/')[0] ?? '';
  return (PROFILE_TABS as readonly string[]).includes(segment) ? (segment as ProfileTab) : 'overview';
}
