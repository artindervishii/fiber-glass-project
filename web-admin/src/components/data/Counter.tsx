import { cn } from '@/lib/cn';

const tones = {
  /** Sidebar and bell: a decision is waiting. */
  warning: 'bg-status-warning text-text-primary',
  /** Tabs and filters: a plain count. */
  neutral: 'bg-surface-sunken text-admin-text-secondary',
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

/** The small count pill (20×18, Inter 600 11/18) used in the sidebar, tabs and the bell. */
export function Counter({ value, tone = 'warning', max = 99, label, className }: CounterProps) {
  const text = value > max ? `${max}+` : String(value);
  return (
    <span
      className={cn(
        'inline-flex h-18 min-w-20 shrink-0 items-center justify-center rounded-full px-6 ui-counter',
        tones[tone],
        className,
      )}
    >
      <span aria-hidden={label ? true : undefined}>{text}</span>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
