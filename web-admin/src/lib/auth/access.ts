import type { components } from '@/api/schema';

export type Access = components['schemas']['AccessResponse'];
export type Me = components['schemas']['MeResponse'];
export type PermissionScope = NonNullable<components['schemas']['EffectivePermission']['scope']>;

const SCOPE_WIDTH: Record<PermissionScope, number> = { SELF: 0, TEAM: 1, ALL: 2 };

/**
 * True when the account holds the permission. With `minScope`, the held scope must be at least that wide
 * (TEAM is met by TEAM or ALL). Only for showing or hiding UI: the backend checks every request itself.
 */
export function can(access: Pick<Access, 'permissions'>, code: string, minScope?: PermissionScope): boolean {
  const permission = access.permissions.find((p) => p.code === code);
  if (!permission) return false;
  if (!minScope) return true;
  return permission.scope !== undefined && SCOPE_WIDTH[permission.scope] >= SCOPE_WIDTH[minScope];
}

/** Permissions that reach other employees' records: held with TEAM or ALL scope. */
export function canForOthers(access: Pick<Access, 'permissions'>, code: string): boolean {
  return can(access, code, 'TEAM');
}
