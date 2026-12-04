'use client';

import { ToggleGroup } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface SegmentOption<V extends string> {
  value: V;
  label: ReactNode;
  /** Accessible name when the label is only an icon. */
  'aria-label'?: string;
}

export interface SegmentedControlProps<V extends string> {
  value: V;
  onValueChange: (value: V) => void;
  options: readonly SegmentOption<V>[];
  'aria-label': string;
  size?: 'default' | 'small';
  className?: string;
}

/** Week | Month style switch: a sunken track with the chosen segment raised. One value is always chosen. */
export function SegmentedControl<V extends string>({
  value,
  onValueChange,
  options,
  size = 'default',
  className,
  'aria-label': ariaLabel,
}: SegmentedControlProps<V>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as V);
      }}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-2 rounded-control bg-surface-sunken p-2',
        size === 'default' ? 'h-control-default' : 'h-control-small',
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option['aria-label']}
          className={cn(
            'inline-flex h-full items-center justify-center gap-6 rounded-cell border border-transparent fga-body-strong text-admin-text-tertiary transition-colors duration-150 outline-none',
            'hover:text-text-primary focus-visible:shadow-focus-ring [&_svg]:size-16',
            'data-[state=on]:border-admin-border-default data-[state=on]:bg-surface-raised data-[state=on]:text-text-primary',
            size === 'default' ? 'px-12' : 'px-8',
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
