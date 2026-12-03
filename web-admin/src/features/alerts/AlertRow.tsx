'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import type { Alert } from './api';
import { alertHref, alertLook, toneClasses } from './alertView';
import { useAlertText, useAlertTime } from './useAlertText';

/**
 * One alert of the notification center: a tinted icon, what happened, the detail line and when. Unread alerts
 * carry the cyan dot; alerts somebody already dealt with say so. Opening one marks it as read.
 */
export function AlertRow({ alert, onOpen }: { alert: Alert; onOpen: (alert: Alert) => void }) {
  const t = useTranslations('alerts');
  const text = useAlertText()(alert);
  const time = useAlertTime()(alert.createdAt);
  const { icon: Icon, tone } = alertLook(alert);
  const href = alertHref(alert);
  const unread = !alert.readAt;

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
        <span className="fga-body-default text-admin-text-secondary">{text.detail}</span>
        <span className="mt-2 fga-caption text-admin-text-tertiary">
          {time}
          {alert.resolvedAt ? ` · ${t('dealtWith')}` : null}
        </span>
      </span>
      {unread ? (
        <span className="mt-6 size-8 shrink-0 rounded-full bg-brand-fiber-cyan">
          <span className="sr-only">{t('unread')}</span>
        </span>
      ) : null}
    </>
  );

  const rowClasses = 'flex w-full items-start gap-12 px-16 py-12 text-left';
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
