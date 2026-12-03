import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Skeleton } from '../feedback/Skeleton';

export interface StatProps {
  label: ReactNode;
  /** Already formatted by the caller (numbers come from the backend; the web app does not compute them). */
  value: ReactNode;
  /** Line under the value ("in 6 crews", "67 % of staff"). */
  caption?: ReactNode;
  /** A colour dot before the label, matching the status bar segment (a bg-* class). */
  dotClassName?: string;
  loading?: boolean;
  className?: string;
}

/** A KPI figure: FGA/Label label, FGA/Display/KPI value and a caption, 2 px apart. */
export function Stat({ label, value, caption, dotClassName, loading = false, className }: StatProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex min-w-0 items-center gap-6 fga-label text-admin-text-tertiary">
        {dotClassName ? (
          <span aria-hidden className={cn('size-8 shrink-0 rounded-full', dotClassName)} />
        ) : null}
        <span className="truncate">{label}</span>
      </div>
      {loading ? (
        <>
          <Skeleton className="my-4 h-24 w-1/2" />
          {caption !== undefined ? <Skeleton className="h-12 w-3/4" /> : null}
        </>
      ) : (
        <>
          <p className="fga-display-kpi text-text-primary tabular-nums">{value}</p>
          {caption ? <p className="truncate fga-caption text-admin-text-tertiary">{caption}</p> : null}
        </>
      )}
    </div>
  );
}

export interface StatCardProps extends StatProps {
  /** Link or button in the card's corner. */
  action?: ReactNode;
}

/** A single KPI in its own card (dashboard side tiles, report summaries). */
export function StatCard({ action, className, ...stat }: StatCardProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-start justify-between gap-12 rounded-card border border-admin-border-default bg-surface-default p-16 shadow-card',
        className,
      )}
    >
      <Stat {...stat} />
      {action}
    </div>
  );
}

export interface StatusBarSegment {
  key: string;
  label: string;
  value: number;
  /** A bg-* token class. */
  className: string;
}

/** The stacked "workforce by status" bar: proportional segments 2 px apart, with an accessible summary. */
export function StatusBar({ segments, label }: { segments: readonly StatusBarSegment[]; label: string }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const summary = segments.map((s) => `${s.label}: ${s.value}`).join(', ');
  return (
    <div
      role="img"
      aria-label={`${label}. ${summary}`}
      className="flex h-10 gap-2 overflow-hidden rounded-full"
    >
      {total === 0 ? (
        <span className="flex-1 bg-surface-sunken" />
      ) : (
        segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <span key={s.key} className={s.className} style={{ flexGrow: s.value, flexBasis: 0 }} />
          ))
      )}
    </div>
  );
}
