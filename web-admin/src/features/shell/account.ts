import type { Me } from '@/lib/auth/access';

/** Built-in roles, most privileged first; the account shows the first one it holds. */
export const ROLE_ORDER = [
  'SUPER_ADMIN',
  'ADMIN',
  'HR_MANAGER',
  'PAYROLL',
  'SUPERVISOR',
  'EMPLOYEE',
] as const;
export type BuiltInRole = (typeof ROLE_ORDER)[number];

export function isBuiltInRole(role: string): role is BuiltInRole {
  return (ROLE_ORDER as readonly string[]).includes(role);
}

/** The role to show under the name: the most privileged built-in role, else the first custom one. */
export function primaryRole(roles: readonly string[]): string | undefined {
  return ROLE_ORDER.find((role) => roles.includes(role)) ?? roles[0];
}

export interface AccountSummary {
  name?: string;
  email?: string;
  role?: string;
}

export function accountSummary(profile: Me | undefined, roles: readonly string[]): AccountSummary {
  return {
    name: profile?.displayName,
    email: profile?.email,
    role: primaryRole(profile?.roles ?? roles),
  };
}
