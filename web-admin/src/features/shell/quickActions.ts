import { Download, type LucideIcon, Map, Megaphone, Users, UsersRound } from 'lucide-react';
import type { Route } from 'next';
import { type Access, can, canForOthers } from '@/lib/auth/access';

export type QuickActionKey =
  'addEmployee' | 'createTeam' | 'createProject' | 'sendAnnouncement' | 'exportTimesheets';

export interface QuickAction {
  key: QuickActionKey;
  group: 'create' | 'export';
  /** Form routes of the sections; each section's session builds the page behind it. */
  href: Route;
  icon: LucideIcon;
  /** Works while the New menu is open (Dashboard · Quick actions). */
  shortcut: string;
  visible: (access: Access) => boolean;
}

const route = (path: string) => path as Route;

export const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    key: 'addEmployee',
    group: 'create',
    href: route('/employees/new'),
    icon: Users,
    shortcut: 'E',
    visible: (a) => can(a, 'employees.manage'),
  },
  {
    key: 'createTeam',
    group: 'create',
    href: route('/teams/new'),
    icon: UsersRound,
    shortcut: 'T',
    visible: (a) => can(a, 'teams.manage'),
  },
  {
    key: 'createProject',
    group: 'create',
    href: route('/projects/new'),
    icon: Map,
    shortcut: 'P',
    visible: (a) => can(a, 'projects.manage'),
  },
  {
    key: 'sendAnnouncement',
    group: 'create',
    href: route('/notifications/new'),
    icon: Megaphone,
    shortcut: 'A',
    visible: (a) => can(a, 'announcements.publish'),
  },
  {
    key: 'exportTimesheets',
    group: 'export',
    href: route('/reports?template=monthly-timesheets'),
    icon: Download,
    shortcut: 'X',
    visible: (a) => canForOthers(a, 'timesheets.read'),
  },
];

export function visibleQuickActions(access: Access): QuickAction[] {
  return QUICK_ACTIONS.filter((action) => action.visible(access));
}

/** The action whose key hint matches a pressed key, ignoring case and modifier combinations. */
export function quickActionForKey(
  actions: readonly QuickAction[],
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): QuickAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return undefined;
  const key = event.key.toUpperCase();
  return actions.find((action) => action.shortcut === key);
}
