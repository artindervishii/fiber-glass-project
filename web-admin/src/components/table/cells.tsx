import { ArrowRight } from 'lucide-react';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Avatar } from '../data/Avatar';

/*
 * Cell types: use the same cell for the same kind of data on every page. Numbers, durations, totals and dates
 * use tabular digits.
 */

/** Avatar, name and a secondary line (employee number). */
export function PersonCell({
  name,
  secondary,
  className,
}: {
  name: string;
  secondary?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-8', className)}>
      <Avatar name={name} />
      <div className="min-w-0">
        <p className="truncate fga-body-strong text-text-primary">{name}</p>
        {secondary ? <p className="truncate fga-caption text-admin-text-tertiary">{secondary}</p> : null}
      </div>
    </div>
  );
}

/** Two lines: primary text and a tertiary caption. */
export function TwoLineCell({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="truncate fga-body-default text-text-primary">{primary}</p>
      {secondary ? <p className="truncate fga-caption text-admin-text-tertiary">{secondary}</p> : null}
    </div>
  );
}

/** A figure, right aligned with tabular digits; pass the backend's value already formatted. */
export function NumberCell({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span className={cn('block text-right tabular-nums', strong ? 'fga-body-strong' : 'fga-body-default')}>
      {children}
    </span>
  );
}

/** Before → after, the new value in bold ("10:00 → 8:00"). */
export function ChangeCell({ from, to, label }: { from: ReactNode; to: ReactNode; label?: string }) {
  return (
    <span className="inline-flex items-center gap-6 tabular-nums" aria-label={label}>
      <span className="fga-body-default text-admin-text-secondary">{from}</span>
      <ArrowRight aria-hidden className="size-12 text-admin-text-tertiary" strokeWidth={1.75} />
      <span className="fga-body-strong text-text-primary">{to}</span>
    </span>
  );
}

/** The drawn "—" for a value that is not there; read as "none" by screen readers. */
export function EmptyValue({ label }: { label: string }) {
  return (
    <span className="text-admin-text-tertiary">
      <span aria-hidden>—</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
