'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Badge } from '@/components/feedback/StatusBadge';
import { useSignOut } from '@/features/shell/useSignOut';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { AuthCard, AuthHeading } from './AuthCard';

export interface DeniedAccount {
  name: string;
  employeeNumber?: string;
  team?: string;
}

/**
 * Access denied: the account may only use the mobile app. Shows who is signed in and lets them switch
 * accounts. Asking an administrator for access needs a request flow the backend does not have, so that
 * button is left out.
 */
export function AccessDeniedCard({ account, signedIn }: { account?: DeniedAccount; signedIn: boolean }) {
  const t = useTranslations('auth.accessDenied');
  const { signOut, pending } = useSignOut();
  const meta = [account?.employeeNumber, account?.team].filter(Boolean).join(' · ');
  return (
    <AuthCard>
      <AuthHeading
        icon={<Lock strokeWidth={1.75} />}
        tone="warning"
        title={t('title')}
        subtitle={signedIn ? t('body') : t('signedOutBody')}
      />
      {account ? (
        <div className="flex items-center gap-12 rounded-menu bg-admin-surface-subtle p-12">
          <Avatar name={account.name} size="medium" />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate fg-label-caption text-text-primary">{account.name}</p>
            {meta ? <p className="truncate fga-caption text-admin-text-tertiary">{meta}</p> : null}
          </div>
          <Badge tone="neutral">{t('mobileOnly')}</Badge>
        </div>
      ) : null}
      {signedIn ? (
        <Button variant="primary" size="large" fullWidth loading={pending} onClick={() => void signOut()}>
          {pending ? t('signingOut') : t('signOut')}
        </Button>
      ) : (
        <Button asChild variant="primary" size="large" fullWidth>
          <Link href={AUTH_ROUTES.signIn}>{t('signIn')}</Link>
        </Button>
      )}
    </AuthCard>
  );
}
