'use client';

import { ChevronDown, Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const chip =
  'inline-flex h-control-default shrink-0 items-center gap-6 rounded-control border px-12 fga-body-strong outline-none transition-colors duration-150 focus-visible:shadow-focus-ring [&_svg]:size-16';

export interface FilterChipProps extends Omit<ComponentPropsWithRef<'button'>, 'value'> {
  label: ReactNode;
  /** The chosen value. Without one the chip shows "Team ▾"; with one, "Team: Crew 4" on accent. */
  value?: ReactNode;
}

/**
 * A filter in a filter bar. Use it as the trigger of a Popover or DropdownMenu (`asChild`), and put a
 * FilterChipClear next to it while a value is set.
 */
export function FilterChip({ label, value, className, type = 'button', ...props }: FilterChipProps) {
  const active = value !== undefined && value !== null && value !== '';
  return (
    <button
      type={type}
      className={cn(
        chip,
        active
          ? 'rounded-r-none border-r-0 border-admin-accent-border bg-accent-subtle text-admin-accent-strong'
          : 'border-admin-border-strong bg-surface-default text-admin-text-secondary hover:bg-admin-surface-subtle hover:text-text-primary aria-expanded:bg-admin-surface-subtle',
        className,
      )}
      {...props}
    >
      {active ? (
        <>
          <span className="fga-body-default">{label}:</span> <span>{value}</span>
        </>
      ) : (
        <>
          <span>{label}</span>
          <ChevronDown aria-hidden strokeWidth={1.75} />
        </>
      )}
    </button>
  );
}

/** The × that removes an active filter; sits flush right of an active FilterChip. */
export function FilterChipClear({ label, onClear }: { label: string; onClear: () => void }) {
  const t = useTranslations('common.filters');
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={t('remove', { filter: label })}
      className={cn(
        chip,
        '-ml-8 rounded-l-none border-l-0 border-admin-accent-border bg-accent-subtle pr-8 pl-4 text-admin-accent-strong hover:bg-admin-accent-border',
      )}
    >
      <X aria-hidden strokeWidth={1.75} />
    </button>
  );
}

/** Dashed "+ Add filter" chip. */
export function AddFilterChip({ className, type = 'button', ...props }: ComponentPropsWithRef<'button'>) {
  const t = useTranslations('common.filters');
  return (
    <button
      type={type}
      className={cn(
        chip,
        'border-dashed border-admin-border-strong bg-surface-default text-admin-text-tertiary hover:text-text-primary',
        className,
      )}
      {...props}
    >
      <Plus aria-hidden strokeWidth={1.75} />
      {t('add')}
    </button>
  );
}
