'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/button/Button';
import { cn } from '@/lib/cn';
import type { Alert } from './api';
import { alertHref, alertLook, toneClasses } from './alertView';
import { useAlertText, useAlertTime } from './useAlertText';

/** Requests still waiting for a decision say "Review"; every other alert "Open". */
function actionKey(alert: Alert): 'review' | 'open' {
  const request = alert.target.type === 'LEAVE_REQUEST' || alert.target.type === 'TIME_CORRECTION';
  return request && !alert.resolvedAt ? 'review' : 'open';
}

/**
 * One alert: a tinted icon, what happened, the detail line and when. Unread alerts carry the cyan dot; alerts
 * somebody already dealt with say so. Opening one marks it as read. `panel` is the bell's compact row; `page`
 * is the System alerts row with the time and the drawn Review/Open button on the right (the whole row is the
 * link, so the button is only its visible end).
 */
export function AlertRow({
  alert,
  onOpen,
  layout = 'panel',
}: {
  alert: Alert;
  onOpen: (alert: Alert) => void;
  layout?: 'panel' | 'page';
}) {
  const t = useTranslations('alerts');
  const text = useAlertText()(alert);
  const time = useAlertTime()(alert.createdAt);
  const { icon: Icon, tone } = alertLook(alert);
  const href = alertHref(alert);
  const unread = !alert.readAt;
  const page = layout === 'page';
  const dealtWith = alert.resolvedAt ? ` · ${t('dealtWith')}` : null;

  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          'flex size-32 shrink-0 items-center justify-center rounded-control [&_svg]:size-16',
          toneClasses[tone],
        )}
      >
        <Icon strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn('text-text-primary', unread ? 'fga-body-strong' : 'fga-body-default font-medium')}
        >
          {text.title}
        </span>
        <span className="fga-body-default text-admin-text-secondary">
          {text.detail}
          {page ? dealtWith : null}
        </span>
        <span className={cn('mt-2 fga-caption text-admin-text-tertiary', page && 'tablet:hidden')}>
          {time}
          {page ? null : dealtWith}
        </span>
      </span>
      {page ? (
        <>
          <span className="hidden shrink-0 fga-body-default whitespace-nowrap text-admin-text-tertiary tablet:block">
            {time}
          </span>
          {href ? (
            <span
              aria-hidden
              className={cn(
                buttonVariants({ variant: 'secondary', size: 'small' }),
                'hidden shrink-0 tablet:inline-flex',
              )}
            >
              {t(`page.${actionKey(alert)}`)}
            </span>
          ) : null}
        </>
      ) : null}
      {unread ? (
        <span className={cn('mt-6 size-8 shrink-0 rounded-full bg-brand-fiber-cyan', page && 'tablet:mt-0')}>
          <span className="sr-only">{t('unread')}</span>
        </span>
      ) : page ? (
        <span aria-hidden className="size-8 shrink-0" />
      ) : null}
    </>
  );

  const rowClasses = cn(
    'flex w-full gap-12 px-16 py-12 text-left',
    page ? 'items-start tablet:items-center' : 'items-start',
  );
  return (
    <li className="border-b border-admin-border-default last:border-b-0">
      {href ? (
        <Link
          href={href}
          onClick={() => onOpen(alert)}
          className={cn(
            rowClasses,
            'outline-none hover:bg-admin-surface-subtle focus-visible:bg-admin-surface-subtle focus-visible:shadow-focus-ring',
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={rowClasses}>{content}</div>
      )}
    </li>
  );
}
