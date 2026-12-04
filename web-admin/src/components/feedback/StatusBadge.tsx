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
 * Status badges (Status badges board, handoff/status-badges.md): 22 px pill, radius 6, FGA/Label, a 6 px dot
 * or a 12 px icon. Colour plus icon or dot, never colour alone.
 */

export type BadgeTone =
  'success' | 'warning' | 'danger' | 'accent' | 'violet' | 'neutral' | 'outlineWarning' | 'dashed';

const toneClasses: Record<BadgeTone, string> = {
  success: 'bg-status-success-subtle text-status-success-text',
  warning: 'bg-status-warning-subtle text-status-warning-text',
  danger: 'bg-status-danger-subtle text-status-danger-text',
  accent: 'bg-accent-subtle text-admin-accent-strong',
  violet: 'bg-admin-status-violet-subtle text-admin-status-violet-text',
  neutral: 'bg-surface-sunken text-admin-text-secondary',
  outlineWarning: 'border border-status-warning bg-surface-default px-6 text-status-warning-text',
  dashed: 'border border-dashed border-admin-border-input bg-surface-default px-6 text-admin-text-secondary',
};

export interface BadgeProps {
  tone: BadgeTone;
  /** A 12 px icon; without one the badge shows a dot unless `dot` is false. */
  icon?: LucideIcon;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone, icon: Icon, dot = true, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-22 shrink-0 items-center gap-6 rounded-control px-8 fga-label whitespace-nowrap',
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

interface StatusStyle {
  tone: BadgeTone;
  icon?: LucideIcon;
}

/** Every drawn status, keyed by the API enum (and `common.status.*` message key). */
export const STATUS_STYLES = {
  // Attendance
  WORKING: { tone: 'success' },
  ON_BREAK: { tone: 'warning' },
  NOT_STARTED: { tone: 'neutral' },
  FINISHED: { tone: 'neutral', icon: Check },
  ON_LEAVE: { tone: 'accent' },
  ABSENT: { tone: 'danger', icon: CircleX },
  MISSING_CLOCK_OUT: { tone: 'outlineWarning', icon: TriangleAlert },
  PENDING_SYNC: { tone: 'dashed', icon: RefreshCw },
  // Requests and approval
  PENDING: { tone: 'warning' },
  APPROVED: { tone: 'success', icon: Check },
  REJECTED: { tone: 'danger', icon: X },
  CANCELLED: { tone: 'neutral' },
  CLARIFICATION_REQUESTED: { tone: 'accent', icon: MessageSquare },
  RETURNED: { tone: 'outlineWarning', icon: Undo2 },
  LOCKED: { tone: 'neutral', icon: Lock },
  // Employees and projects
  ACTIVE: { tone: 'success' },
  INVITED: { tone: 'accent', icon: Mail },
  INACTIVE: { tone: 'neutral' },
  PLANNING: { tone: 'accent' },
  PLANNED: { tone: 'accent' },
  ON_HOLD: { tone: 'warning', icon: Pause },
  COMPLETED: { tone: 'neutral', icon: Check },
  ARCHIVED: { tone: 'dashed' },
  // Messages and exports
  SENT: { tone: 'success', icon: Check },
  SCHEDULED: { tone: 'accent', icon: Clock },
  DRAFT: { tone: 'neutral' },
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
    <Badge tone={style.tone} icon={style.icon} className={className}>
      {t(status)}
    </Badge>
  );
}
