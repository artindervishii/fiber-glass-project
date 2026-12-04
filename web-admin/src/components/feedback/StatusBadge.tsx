'use client';

import {
  Check,
  CircleX,
  Clock,
  Lock,
  type LucideIcon,
  Mail,
  MessageSquare,
  Pause,
  RefreshCw,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/*
 * Two kinds of marker. A StatusBadge is the status of a record (Working, Approved, Failed): a dot or a 12 px icon
 * in the status colour plus the label in body text, with no fill, so a table full of statuses stays calm. A Badge
 * is a small tinted label for a fact about a row (Built-in, Current, Default); use it sparingly, mostly neutral.
 * Never colour alone: there is always a label.
 */

export type BadgeTone = 'success' | 'warning' | 'danger' | 'accent' | 'violet' | 'neutral';

const toneClasses: Record<BadgeTone, string> = {
  success: 'bg-status-success-subtle text-status-success-text',
  warning: 'bg-status-warning-subtle text-status-warning-text',
  danger: 'bg-status-danger-subtle text-status-danger-text',
  accent: 'bg-accent-subtle text-admin-accent-strong',
  violet: 'bg-admin-status-violet-subtle text-admin-status-violet-text',
  neutral: 'bg-status-neutral-subtle text-admin-text-secondary',
};

export interface BadgeProps {
  tone: BadgeTone;
  /** A 12 px icon before the label. */
  icon?: LucideIcon;
  /** A 6 px dot before the label (when there is no icon). */
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

/** A small tinted label: 20 px high, radius 6, FGA/Label. */
export function Badge({ tone, icon: Icon, dot = false, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-20 shrink-0 items-center gap-4 rounded-control px-6 fga-label whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {Icon ? (
        <Icon aria-hidden className="size-12 shrink-0" strokeWidth={2} />
      ) : dot ? (
        <span aria-hidden className="size-6 shrink-0 rounded-full bg-current" />
      ) : null}
      {children}
    </span>
  );
}

/** The colour of a status: the semantic set plus info (indigo) and neutral (grey). */
export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const markerClasses: Record<StatusTone, { dot: string; icon: string }> = {
  success: { dot: 'bg-status-success', icon: 'text-status-success-text' },
  warning: { dot: 'bg-status-warning', icon: 'text-status-warning-text' },
  danger: { dot: 'bg-status-danger', icon: 'text-status-danger-text' },
  info: { dot: 'bg-admin-status-violet-text', icon: 'text-admin-status-violet-text' },
  neutral: { dot: 'bg-text-disabled', icon: 'text-admin-text-tertiary' },
};

export interface StatusMarkProps {
  tone: StatusTone;
  /** A 12 px icon in place of the dot. */
  icon?: LucideIcon;
  /** A ring instead of a filled dot, for states that are not settled yet (waiting to sync, archived). */
  hollow?: boolean;
  children: ReactNode;
  className?: string;
}

/** Dot (or icon) plus label, no fill. Use it for statuses that are not one of the drawn API enums. */
export function StatusMark({ tone, icon: Icon, hollow = false, children, className }: StatusMarkProps) {
  const marker = markerClasses[tone];
  return (
    <span
      className={cn(
        'inline-flex min-w-0 shrink-0 items-center gap-6 fga-body-default whitespace-nowrap text-text-primary',
        className,
      )}
    >
      {Icon ? (
        <Icon aria-hidden className={cn('size-12 shrink-0', marker.icon)} strokeWidth={2.25} />
      ) : (
        <span
          aria-hidden
          className={cn(
            'size-8 shrink-0 rounded-full',
            hollow ? cn('border-2 border-current', marker.icon) : marker.dot,
          )}
        />
      )}
      {children}
    </span>
  );
}

interface StatusStyle {
  tone: StatusTone;
  icon?: LucideIcon;
  hollow?: boolean;
}

/** Every drawn status, keyed by the API enum (and `common.status.*` message key). */
export const STATUS_STYLES = {
  // Attendance
  WORKING: { tone: 'success' },
  ON_BREAK: { tone: 'warning' },
  NOT_STARTED: { tone: 'neutral', hollow: true },
  FINISHED: { tone: 'neutral', icon: Check },
  ON_LEAVE: { tone: 'info' },
  ABSENT: { tone: 'danger', icon: CircleX },
  MISSING_CLOCK_OUT: { tone: 'warning', icon: TriangleAlert },
  PENDING_SYNC: { tone: 'neutral', icon: RefreshCw },
  // Requests and approval
  PENDING: { tone: 'warning' },
  APPROVED: { tone: 'success', icon: Check },
  REJECTED: { tone: 'danger', icon: X },
  CANCELLED: { tone: 'neutral' },
  CLARIFICATION_REQUESTED: { tone: 'info', icon: MessageSquare },
  RETURNED: { tone: 'warning', icon: Undo2 },
  LOCKED: { tone: 'neutral', icon: Lock },
  // Employees and projects
  ACTIVE: { tone: 'success' },
  INVITED: { tone: 'info', icon: Mail },
  INACTIVE: { tone: 'neutral' },
  PLANNING: { tone: 'info', hollow: true },
  PLANNED: { tone: 'info' },
  ON_HOLD: { tone: 'warning', icon: Pause },
  COMPLETED: { tone: 'neutral', icon: Check },
  ARCHIVED: { tone: 'neutral', hollow: true },
  // Messages and exports
  SENT: { tone: 'success', icon: Check },
  SCHEDULED: { tone: 'info', icon: Clock },
  DRAFT: { tone: 'neutral', hollow: true },
  READY: { tone: 'success', icon: Check },
  FAILED: { tone: 'danger', icon: CircleX },
  SYNCED: { tone: 'success', icon: Check },
} as const satisfies Record<string, StatusStyle>;

export type BadgeStatus = keyof typeof STATUS_STYLES;

export function isBadgeStatus(value: string): value is BadgeStatus {
  return Object.hasOwn(STATUS_STYLES, value);
}

/** A drawn status with its localized label: `<StatusBadge status="WORKING" />`. */
export function StatusBadge({ status, className }: { status: BadgeStatus; className?: string }) {
  const t = useTranslations('common.status');
  const style: StatusStyle = STATUS_STYLES[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon} hollow={style.hollow} className={className}>
      {t(status)}
    </StatusMark>
  );
}
