'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type { Role } from './api';

/** A role's name: the built-in roles in the reading language, custom roles as named in Settings. */
export function useRoleName(): (role: Pick<Role, 'code' | 'name'> | string) => string {
  const t = useTranslations('shell.roles');
  const lookup = t as unknown as { (key: string): string; has: (key: string) => boolean };
  return useCallback(
    (role) => {
      const code = typeof role === 'string' ? role : role.code;
      if (lookup.has(code)) return lookup(code);
      return typeof role === 'string' ? role : role.name;
    },
    [lookup],
  );
}
