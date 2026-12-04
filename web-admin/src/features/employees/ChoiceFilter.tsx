'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { cn } from '@/lib/cn';

export interface ChoiceOption {
  value: string;
  label: string;
  /** Second line ("Markus Vogel" under a team). */
  hint?: string;
}

/**
 * A filter chip that picks one value from a short list (team, role, status). The list comes from the backend;
 * while it loads the popover says so, and a failed load says it could not be loaded.
 */
export function ChoiceFilter({
  label,
  value,
  options,
  onChange,
  loading = false,
  failed = false,
}: {
  label: string;
  value: string | undefined;
  options: readonly ChoiceOption[];
  onChange: (value: string | undefined) => void;
  loading?: boolean;
  failed?: boolean;
}) {
  const t = useTranslations('employees.filters');
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  return (
    <span className="inline-flex">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FilterChip label={label} value={chosen?.label ?? (value ? '…' : undefined)} />
        </PopoverTrigger>
        <PopoverContent
          label={label}
          className="flex max-h-[var(--radix-popover-content-available-height)] w-menu flex-col overflow-y-auto p-4"
        >
          {loading ? (
            <p
              role="status"
              className="flex items-center gap-8 px-8 py-8 fga-body-default text-admin-text-tertiary"
            >
              <Spinner />
              {t('loadingOptions')}
            </p>
          ) : failed ? (
            <p role="alert" className="px-8 py-8 fga-body-default text-status-danger-text">
              {t('optionsFailed')}
            </p>
          ) : options.length === 0 ? (
            <p className="px-8 py-8 fga-body-default text-admin-text-tertiary">{t('noOptions')}</p>
          ) : (
            <ul role="listbox" aria-label={label} className="flex flex-col">
              {options.map((option) => {
                const selected = option.value === value;
                return (
                  <li key={option.value} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(selected ? undefined : option.value);
                        setOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center gap-8 rounded-control px-8 py-6 text-left outline-none',
                        'hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring',
                      )}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cn(
                            'truncate text-text-primary',
                            selected ? 'fga-body-strong' : 'fga-body-default',
                          )}
                        >
                          {option.label}
                        </span>
                        {option.hint ? (
                          <span className="truncate fga-caption text-admin-text-tertiary">{option.hint}</span>
                        ) : null}
                      </span>
                      {selected ? (
                        <Check aria-hidden className="size-16 shrink-0 text-text-primary" strokeWidth={2} />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      {value ? <FilterChipClear label={label} onClear={() => onChange(undefined)} /> : null}
    </span>
  );
}
