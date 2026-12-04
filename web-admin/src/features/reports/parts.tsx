'use client';

import { ChevronLeft, ChevronRight, FileQuestion } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { StateTile } from '@/components/feedback/States';
import { PageBody } from '@/components/navigation/PageHeader';
import { cn } from '@/lib/cn';

/*
 * Pieces of the record pages (a correction, a leave request, a project, an announcement): label/value lists,
 * a request history, Previous/Next through a queue, and the loading and not-found states.
 */

/** Label/value rows, label on the left from 768 px. */
export function DetailList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn('flex flex-col divide-y divide-admin-border-default', className)}>{children}</dl>;
}

export function DetailRow({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'grid gap-2 py-8 first:pt-0 last:pb-0 tablet:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] tablet:gap-16',
        className,
      )}
    >
      <dt className="fga-body-default text-admin-text-tertiary">{label}</dt>
      <dd className="min-w-0 fga-body-default text-text-primary">{children}</dd>
    </div>
  );
}

export interface HistoryEntry {
  key: string;
  title: ReactNode;
  meta?: ReactNode;
  /** Quoted text under the entry (a message to the employee). */
  quote?: string;
  /** The current or most recent step gets a filled marker. */
  current?: boolean;
}

/** A vertical history: newest first, a small marker per step. */
export function History({ entries, label }: { entries: readonly HistoryEntry[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-col">
      {entries.map((entry, index) => (
        <li key={entry.key} className="relative flex gap-12 pb-16 last:pb-0">
          {index < entries.length - 1 ? (
            <span aria-hidden className="absolute top-12 bottom-0 left-4 w-px bg-admin-border-default" />
          ) : null}
          <span
            aria-hidden
            className={cn(
              'relative mt-4 size-8 shrink-0 rounded-full border-2',
              entry.current
                ? 'border-text-primary bg-text-primary'
                : 'border-admin-border-strong bg-surface-default',
            )}
          />
          <div className="flex min-w-0 flex-col gap-2">
            <p className="fga-body-strong text-text-primary">{entry.title}</p>
            {entry.meta ? <p className="fga-caption text-admin-text-tertiary">{entry.meta}</p> : null}
            {entry.quote ? (
              <p className="mt-2 fga-body-default text-admin-text-secondary">“{entry.quote}”</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Previous · 2 of 5 · Next through a review queue. */
export function QueueNav({
  index,
  total,
  previous,
  next,
  label,
}: {
  /** Zero-based position, or -1 when the record is not in the queue. */
  index: number;
  total: number;
  previous?: Route;
  next?: Route;
  label: string;
}) {
  const t = useTranslations('reports.parts');
  if (total === 0) return null;
  return (
    <nav aria-label={label} className="flex items-center gap-4">
      <Button asChild={Boolean(previous)} variant="ghost" disabled={!previous}>
        {previous ? (
          <Link href={previous}>
            <ChevronLeft aria-hidden strokeWidth={1.75} />
            {t('previous')}
          </Link>
        ) : (
          <>
            <ChevronLeft aria-hidden strokeWidth={1.75} />
            {t('previous')}
          </>
        )}
      </Button>
      {index >= 0 ? (
        <span className="fga-body-default text-admin-text-tertiary tabular-nums">
          {t('position', { position: index + 1, total })}
        </span>
      ) : null}
      <Button asChild={Boolean(next)} variant="ghost" disabled={!next}>
        {next ? (
          <Link href={next}>
            {index >= 0 ? t('next') : t('firstWaiting')}
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </Link>
        ) : (
          <>
            {t('next')}
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </>
        )}
      </Button>
    </nav>
  );
}

/** The shape of a record page while it loads. */
export function RecordSkeleton({ label }: { label: string }) {
  return (
    <PageBody>
      <div role="status" aria-label={label} className="flex flex-col gap-24">
        <div className="flex items-center gap-12">
          <Skeleton round className="size-40" />
          <div className="flex flex-1 flex-col gap-8">
            <Skeleton className="h-20 w-1/3" />
            <Skeleton className="h-12 w-1/2" />
          </div>
        </div>
        <div className="grid gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Card>
            <div className="flex flex-col gap-12">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-16 w-full" />
              ))}
            </div>
          </Card>
          <Card>
            <div className="flex flex-col gap-12">
              <Skeleton className="h-16 w-2/3" />
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </Card>
        </div>
      </div>
    </PageBody>
  );
}

/** A link to a record that no longer exists or never did. */
export function RecordNotFound({
  title,
  body,
  backHref,
  backLabel,
}: {
  title: string;
  body: string;
  backHref: Route;
  backLabel: string;
}) {
  return (
    <PageBody>
      <StateTile
        icon={<FileQuestion strokeWidth={1.75} />}
        title={title}
        actions={
          <Button asChild>
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        }
      >
        {body}
      </StateTile>
    </PageBody>
  );
}
