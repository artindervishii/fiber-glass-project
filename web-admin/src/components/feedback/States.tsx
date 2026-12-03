'use client';

import { CloudOff, Copy, RotateCw, SearchX } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { Button } from '../button/Button';
import { notify } from './Toaster';

/*
 * Empty and error states (Charts, calendar and states board; 16 System States): a 44 px icon tile, one
 * sentence of title (FG/Body/Strong), a line of detail and at most two actions. Errors say that nothing was
 * changed and show the problem reference so support can find the request.
 */

export interface StateTileProps {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Small print under the actions (error number, reference, time). */
  meta?: ReactNode;
  className?: string;
  /** Polite live region for states that replace content after an action. */
  live?: boolean;
}

export function StateTile({ icon, title, children, actions, meta, className, live = false }: StateTileProps) {
  return (
    <div
      role={live ? 'status' : undefined}
      className={cn('mx-auto flex max-w-state flex-col items-center px-16 py-24 text-center', className)}
    >
      <span
        aria-hidden
        className="mb-12 flex size-44 items-center justify-center rounded-dialog bg-surface-sunken text-admin-text-secondary [&_svg]:size-20"
      >
        {icon}
      </span>
      <p className="fg-body-strong text-text-primary">{title}</p>
      {children ? <div className="mt-6 fga-body-default text-admin-text-tertiary">{children}</div> : null}
      {actions ? (
        <div className="mt-16 flex flex-wrap items-center justify-center gap-8">{actions}</div>
      ) : null}
      {meta ? <p className="mt-12 fga-caption text-admin-text-tertiary">{meta}</p> : null}
    </div>
  );
}

export interface EmptyStateProps extends Omit<StateTileProps, 'icon'> {
  icon?: ReactNode;
}

/** Nothing to show yet, or nothing matches the filters (pass a SearchX icon and a "Clear filters" action). */
export function EmptyState({ icon, ...props }: EmptyStateProps) {
  return <StateTile icon={icon ?? <SearchX strokeWidth={1.75} />} {...props} />;
}

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  /** Title such as "Timesheets could not be loaded"; defaults to the generic page title. */
  title?: ReactNode;
  /** Replaces the localized error text under the title. */
  description?: ReactNode;
  retrying?: boolean;
  className?: string;
}

/**
 * A failed load: what happened, that nothing was changed, how to retry. Shows "Error 503 · reference … ·
 * time" and lets the user copy those details for support. The backend's `detail` is never shown.
 */
export function ErrorState({
  error,
  onRetry,
  title,
  description,
  retrying = false,
  className,
}: ErrorStateProps) {
  const t = useTranslations('common');
  const format = useFormatter();
  const message = useErrorMessage();
  const [copied, setCopied] = useState(false);
  const [occurredAt] = useState(() => new Date());
  const apiError = error instanceof ApiError ? error : ApiError.fromThrown(error);
  const time = format.dateTime(occurredAt, { dateStyle: 'medium', timeStyle: 'medium' });
  const details = [
    apiError.status ? t('errorDetails.status', { status: apiError.status }) : null,
    apiError.reference ? t('errorDetails.reference', { reference: apiError.reference }) : null,
    time,
  ]
    .filter(Boolean)
    .join(' · ');

  function copyDetails() {
    navigator.clipboard.writeText(details).then(
      () => setCopied(true),
      () => notify.error(t('copyFailed')),
    );
  }

  return (
    <StateTile
      live
      className={className}
      icon={apiError.isConnectivity ? <CloudOff strokeWidth={1.75} /> : <RotateCw strokeWidth={1.75} />}
      title={title ?? t('states.errorTitle')}
      actions={
        <>
          {onRetry ? (
            <Button
              variant="primary"
              icon={<RotateCw strokeWidth={1.75} />}
              onClick={onRetry}
              loading={retrying}
            >
              {t('actions.retry')}
            </Button>
          ) : null}
          <Button variant="secondary" icon={<Copy strokeWidth={1.75} />} onClick={copyDetails}>
            {copied ? t('actions.copied') : t('actions.copyDetails')}
          </Button>
        </>
      }
      meta={details}
    >
      {description ?? (
        <>
          {message(apiError)} {t('states.nothingChanged')}
        </>
      )}
    </StateTile>
  );
}
