'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from './Field';

export interface SelectOption<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps<V extends string = string> {
  value: V | undefined;
  onValueChange: (value: V) => void;
  options: readonly SelectOption<V>[];
  placeholder?: string;
  size?: 'form' | 'filter';
  disabled?: boolean;
  invalid?: boolean;
  /** Accessible name when the select is not inside a Field. */
  'aria-label'?: string;
  name?: string;
  /** The trigger's id; inside a Field it takes the field's id. */
  id?: string;
  className?: string;
  /** Width of the menu follows the trigger unless set. */
  contentClassName?: string;
  /** Shown in the trigger instead of the chosen option's label, e.g. a short form of it. */
  valueLabel?: ReactNode;
}

/** Select with the drawn chevron and a menu that marks the chosen item with a check. */
export function Select<V extends string = string>({
  value,
  onValueChange,
  options,
  placeholder,
  size = 'form',
  disabled,
  invalid,
  name,
  id,
  className,
  contentClassName,
  valueLabel,
  'aria-label': ariaLabel,
}: SelectProps<V>) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field.invalid ?? false;
  return (
    <SelectPrimitive.Root
      value={value ?? ''}
      onValueChange={(next) => onValueChange(next as V)}
      disabled={disabled}
      name={name}
      required={field.required}
    >
      <SelectPrimitive.Trigger
        id={id ?? field.id}
        aria-label={ariaLabel}
        aria-invalid={isInvalid || undefined}
        aria-describedby={field.describedBy}
        className={cn(
          controlClasses({ size }),
          'justify-between text-left focus-visible:border-border-focus focus-visible:shadow-input-focus-ring',
          'disabled:cursor-not-allowed disabled:border-admin-border-default disabled:bg-surface-sunken disabled:text-admin-text-tertiary',
          'data-[placeholder]:text-admin-text-tertiary',
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <SelectPrimitive.Value placeholder={placeholder}>{valueLabel}</SelectPrimitive.Value>
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className={cn(
            'z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden',
            'rounded-menu border border-admin-border-default bg-surface-raised shadow-overlay motion-safe:animate-fade-in',
            contentClassName,
          )}
        >
          <SelectPrimitive.Viewport className="p-4">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className={cn(
                  'flex h-control-default cursor-default items-center justify-between gap-8 rounded-control px-8 fga-body-default text-text-primary outline-none select-none',
                  'data-[disabled]:text-text-disabled data-[highlighted]:bg-status-neutral-subtle data-[state=checked]:fga-body-strong',
                )}
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="flex items-center">
                  <Check aria-hidden className="size-16 text-text-primary" strokeWidth={2} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
