'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { useProfile } from '@/lib/auth/AccessProvider';
import { useAccountLabels } from './useAccountLabels';

export interface PermissionDeniedProps {
  /** The page's name as the sidebar shows it ("Audit Log"); without it the title is generic. */
  area?: string;
  /** Replaces the generic explanation. */
  children?: ReactNode;
  /** h2 when the page already has a title (a section of Settings). */
  headingLevel?: 'h1' | 'h2';
}

/**
 * Permission denied (16 System States): the account is signed in but its role does not include this page or
 * action. Says who is signed in and leads back to the dashboard. The backend refuses the data either way; this
 * only explains the empty page. Place it in a page's body: `<PageBody><PermissionDenied area="Audit Log" />`.
 * The drawn "Ask an administrator" button is left out: the backend has no request flow for it.
 */
export function PermissionDenied({ area, children, headingLevel: Heading = 'h1' }: PermissionDeniedProps) {
  const t = useTranslations('shell.permissionDenied');
  const tCommon = useTranslations('common.states');
  const account = useAccountLabels();
  const team = useProfile()?.team?.name;
  const meta = [account.role, team].filter(Boolean).join(' · ');
  return (
    <section
      role="status"
      className="mx-auto mt-24 flex w-full max-w-state-card flex-col items-center gap-20 rounded-card border border-admin-border-default bg-surface-default px-24 py-40 text-center shadow-card tablet:mt-56 tablet:py-56"
    >
      <div className="flex flex-col items-center gap-14">
        <span
          aria-hidden
          className="flex size-44 items-center justify-center rounded-dialog bg-surface-sunken text-admin-text-secondary [&_svg]:size-20"
        >
          <Lock strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-6">
          <Heading className="fg-body-strong text-text-primary">
            {area ? t('title', { area }) : tCommon('forbiddenTitle')}
          </Heading>
          <p className="mx-auto max-w-state fga-body-default text-admin-text-tertiary">
            {children ?? tCommon('forbiddenBody')}
          </p>
        </div>
      </div>
      <div className="flex max-w-full items-center gap-12 rounded-card border border-admin-border-default px-12 py-10 text-left">
        <Avatar name={account.name} size="medium" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate fga-body-default text-text-primary">
            {t('signedInAs', { name: account.name })}
          </p>
          {meta ? <p className="truncate fga-caption text-admin-text-tertiary">{meta}</p> : null}
        </div>
      </div>
      <Button asChild variant="primary">
        <Link href="/">{t('backToDashboard')}</Link>
      </Button>
    </section>
  );
}
