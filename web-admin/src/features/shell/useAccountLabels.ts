'use client';

import { useTranslations } from 'next-intl';
import { useAccess, useProfile } from '@/lib/auth/AccessProvider';
import { accountSummary, isBuiltInRole } from './account';

/** Name, email and role text of the signed-in account for the account button, menu and drawer. */
export function useAccountLabels(): { name: string; email?: string; role?: string } {
  const t = useTranslations('shell');
  const access = useAccess();
  const profile = useProfile();
  const summary = accountSummary(profile, access.roles);
  return {
    name: summary.name ?? t('account.noProfile'),
    email: summary.email,
    role: summary.role
      ? isBuiltInRole(summary.role)
        ? t(`roles.${summary.role}`)
        : summary.role
      : undefined,
  };
}
