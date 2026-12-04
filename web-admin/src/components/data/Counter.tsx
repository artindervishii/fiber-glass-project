import { cn } from '@/lib/cn';

const tones = {
  /** Sidebar: a decision is waiting. */
  warning: 'bg-status-warning-subtle text-status-warning-text',
  /** Tabs and filters: a plain count. */
  neutral: 'bg-status-neutral-subtle text-admin-text-secondary',
  /** The bell: unread items, small and solid so it reads on top of the icon. */
  strong: 'bg-action-primary text-action-on-primary',
  /** The active tab's count. */
  accent: 'bg-accent-subtle text-admin-accent-strong',
} as const;

export interface CounterProps {
  value: number;
  tone?: keyof typeof tones;
  /** Counts above this show as "99+". */
  max?: number;
  /** Accessible text such as "5 waiting"; without it the number is read as is. */
  label?: string;
  className?: string;
}

/** The small count (20 px high, radius 6, 11 px tabular numerals) used in the sidebar, tabs and the bell. */
export function Counter({ value, tone = 'warning', max = 99, label, className }: CounterProps) {
  const text = value > max ? `${max}+` : String(value);
  return (
    <span
      className={cn(
        'inline-flex h-20 min-w-20 shrink-0 items-center justify-center rounded-control px-6 ui-counter',
        tones[tone],
        className,
      )}
    >
      <span aria-hidden={label ? true : undefined}>{text}</span>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
