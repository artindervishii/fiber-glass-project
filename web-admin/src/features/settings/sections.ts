import { Building2, CalendarCheck, Clock, Lock, type LucideIcon, MapPin, Shield } from 'lucide-react';
import type { Route } from 'next';
import { type Access, can } from '@/lib/auth/access';

export type SettingsSlug = 'company' | 'working-time' | 'leave' | 'location' | 'roles' | 'security';

export interface SettingsSection {
  slug: SettingsSlug;
  href: Route;
  icon: LucideIcon;
  /** Whether the account may open the section; the backend checks every call itself. */
  visible: (access: Pick<Access, 'permissions'>) => boolean;
}

const policies = (a: Pick<Access, 'permissions'>) => can(a, 'settings.manage');
const schedules = (a: Pick<Access, 'permissions'>) => can(a, 'settings.manage') || can(a, 'schedules.manage');

/**
 * The Settings sections in drawn order. Notifications and Mobile app have no screens and are left out; Security
 * is open to every account because it holds their own password, two-step sign-in and sessions.
 */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  { slug: 'company', href: '/settings/company' as Route, icon: Building2, visible: policies },
  { slug: 'working-time', href: '/settings/working-time' as Route, icon: Clock, visible: schedules },
  { slug: 'leave', href: '/settings/leave' as Route, icon: CalendarCheck, visible: schedules },
  { slug: 'location', href: '/settings/location' as Route, icon: MapPin, visible: policies },
  { slug: 'roles', href: '/settings/roles' as Route, icon: Shield, visible: (a) => can(a, 'roles.manage') },
  { slug: 'security', href: '/settings/security' as Route, icon: Lock, visible: () => true },
];

/** Whether the sidebar lists Settings: company policies. Everyone reaches their own Security from the account menu. */
export function canOpenSettings(access: Pick<Access, 'permissions'>): boolean {
  return can(access, 'settings.manage') || can(access, 'schedules.manage') || can(access, 'roles.manage');
}

export function visibleSections(access: Pick<Access, 'permissions'>): SettingsSection[] {
  return SETTINGS_SECTIONS.filter((section) => section.visible(access));
}
