'use client';

import { createContext, type ReactNode, useCallback, useContext, useMemo } from 'react';
import { type Access, can, type Me, type PermissionScope } from './access';

interface AccessValue {
  access: Access;
  /** GET /me; absent for accounts without an employee record or when the profile could not be loaded. */
  profile?: Me;
}

const AccessContext = createContext<AccessValue | null>(null);

/** Makes the signed-in account's permissions and profile available to the dashboard's client components. */
export function AccessProvider({ access, profile, children }: AccessValue & { children: ReactNode }) {
  const value = useMemo(() => ({ access, profile }), [access, profile]);
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

function useAccessValue(): AccessValue {
  const value = useContext(AccessContext);
  if (!value) throw new Error('useAccess must be used inside the dashboard layout (AccessProvider).');
  return value;
}

export function useAccess(): Access {
  return useAccessValue().access;
}

export function useProfile(): Me | undefined {
  return useAccessValue().profile;
}

/** `can(code, minScope?)` for the signed-in account; for showing or hiding UI only. */
export function useCan(): (code: string, minScope?: PermissionScope) => boolean {
  const access = useAccess();
  return useCallback((code, minScope) => can(access, code, minScope), [access]);
}
