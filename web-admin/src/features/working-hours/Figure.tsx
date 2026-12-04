'use client';

import { type ReactNode } from 'react';
import { Skeleton } from '@/components/feedback/Skeleton';
import { Meter } from './WeekStrip';

/**
 * One figure in a divided summary card (`<dl>`): label, the number that matters, an optional target, meter and
 * caption. Several sit side by side in one card instead of look-alike tiles.
 */
export function Figure({
  label,
  value,
  target,
  caption,
  meter,
  loading,
  tone,
}: {
  label: string;
  value: string;
  target?: string;
  caption?: ReactNode;
  meter?: number;
  loading: boolean;
  /** Draws the value in the attention colour (e.g. open problems that need someone). */
  tone?: 'warning' | 'danger';
}) {
  return (
    <div className="flex min-w-0 flex-col gap-6 p-16 tablet:p-20">
      <dt className="truncate fga-label text-admin-text-tertiary">{label}</dt>
      {loading ? (
        <dd className="flex flex-col gap-8">
          <Skeleton className="h-28 w-1/2" />
          <Skeleton className="h-12 w-3/4" />
        </dd>
      ) : (
        <dd className="flex min-w-0 flex-col gap-6">
          <p className="flex flex-wrap items-baseline gap-x-6">
            <span
              className={
                tone === 'danger'
                  ? 'fga-display-kpi text-status-danger-text tabular-nums'
                  : tone === 'warning'
                    ? 'fga-display-kpi text-status-warning-text tabular-nums'
                    : 'fga-display-kpi text-text-primary tabular-nums'
              }
            >
              {value}
            </span>
            {target ? (
              <span className="fga-body-default text-admin-text-tertiary tabular-nums">{target}</span>
            ) : null}
          </p>
          {meter !== undefined ? <Meter ratio={meter} label={`${label}: ${value} ${target ?? ''}`} /> : null}
          {caption ? <span className="fga-caption text-admin-text-tertiary">{caption}</span> : null}
        </dd>
      )}
    </div>
  );
}
