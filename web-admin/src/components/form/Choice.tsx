'use client';

import { Check, Minus } from 'lucide-react';
import {
  Checkbox as CheckboxPrimitive,
  RadioGroup as RadioPrimitive,
  Switch as SwitchPrimitive,
} from 'radix-ui';
import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';
import { useFieldControl } from './Field';

/*
 * Selection controls from the Buttons and forms board. Toggles save at once; checkboxes and radios need a
 * Save button. Labels are FGA/Body/Default next to a 16 px control, gap 6.
 */

export interface CheckboxProps {
  checked: boolean | 'indeterminate';
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  /** Accessible name when there is no visible label (table rows). */
  'aria-label'?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  disabled,
  name,
  id,
  className,
  'aria-label': ariaLabel,
}: CheckboxProps) {
  const generated = useId();
  const controlId = id ?? generated;
  const box = (
    <CheckboxPrimitive.Root
      id={controlId}
      name={name}
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onCheckedChange={(value) => onCheckedChange(value === true)}
      className={cn(
        'peer flex size-16 shrink-0 items-center justify-center rounded-cell border border-admin-border-input bg-surface-default outline-none',
        'focus-visible:shadow-focus-ring disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=checked]:border-action-primary data-[state=checked]:bg-action-primary',
        'data-[state=indeterminate]:border-action-primary data-[state=indeterminate]:bg-action-primary',
        !label && className,
      )}
    >
      <CheckboxPrimitive.Indicator className="flex text-action-on-primary">
        {checked === 'indeterminate' ? (
          <Minus aria-hidden className="size-12" strokeWidth={2.5} />
        ) : (
          <Check aria-hidden className="size-12" strokeWidth={2.5} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
  if (!label) return box;
  return (
    <div className={cn('flex items-center gap-6', className)}>
      {box}
      <label
        htmlFor={controlId}
        className="fga-body-default text-text-primary peer-disabled:text-text-tertiary"
      >
        {label}
      </label>
    </div>
  );
}

export interface RadioOption<V extends string> {
  value: V;
  label: ReactNode;
  /** One line under the label, in caption text. */
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps<V extends string> {
  value: V | undefined;
  onValueChange: (value: V) => void;
  options: readonly RadioOption<V>[];
  orientation?: 'horizontal' | 'vertical';
  'aria-label'?: string;
  'aria-labelledby'?: string;
  name?: string;
  className?: string;
}

export function RadioGroup<V extends string>({
  value,
  onValueChange,
  options,
  orientation = 'vertical',
  name,
  className,
  ...aria
}: RadioGroupProps<V>) {
  const groupId = useId();
  return (
    <RadioPrimitive.Root
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
      orientation={orientation}
      name={name}
      className={cn(
        'flex',
        orientation === 'vertical' ? 'flex-col gap-8' : 'flex-row flex-wrap gap-16',
        className,
      )}
      {...aria}
    >
      {options.map((option) => {
        const id = `${groupId}-${option.value}`;
        const descriptionId = option.description ? `${id}-description` : undefined;
        return (
          <div
            key={option.value}
            className={cn('flex gap-6', option.description ? 'items-start' : 'items-center')}
          >
            <RadioPrimitive.Item
              id={id}
              value={option.value}
              disabled={option.disabled}
              aria-describedby={descriptionId}
              className={cn(
                'peer flex size-16 shrink-0 items-center justify-center rounded-full border border-admin-border-input bg-surface-default outline-none',
                'focus-visible:shadow-focus-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-action-primary',
                option.description && 'mt-2',
              )}
            >
              <RadioPrimitive.Indicator className="size-8 rounded-full bg-action-primary" />
            </RadioPrimitive.Item>
            {option.description ? (
              <span className="flex min-w-0 flex-col gap-2">
                <label
                  htmlFor={id}
                  className={cn(
                    'fga-body-default',
                    option.disabled ? 'text-text-tertiary' : 'text-text-primary',
                  )}
                >
                  {option.label}
                </label>
                <span id={descriptionId} className="fga-caption text-admin-text-tertiary">
                  {option.description}
                </span>
              </span>
            ) : (
              <label
                htmlFor={id}
                className="fga-body-default text-text-primary peer-disabled:text-text-tertiary"
              >
                {option.label}
              </label>
            )}
          </div>
        );
      })}
    </RadioPrimitive.Root>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  'aria-label'?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/** Toggle: saves at once. Navy (inverted in dark mode) when on; 36×20 track with a 16 px thumb. */
export function Switch({ checked, onCheckedChange, label, disabled, id, className, ...aria }: SwitchProps) {
  const generated = useId();
  const field = useFieldControl();
  const controlId = id ?? field.id ?? generated;
  const control = (
    <SwitchPrimitive.Root
      id={controlId}
      aria-describedby={field.describedBy}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={cn(
        'peer relative inline-flex h-20 w-36 shrink-0 items-center rounded-full bg-admin-border-input p-2 transition-colors duration-150 outline-none',
        'focus-visible:shadow-focus-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-action-primary',
        !label && className,
      )}
      {...aria}
    >
      <SwitchPrimitive.Thumb className="block size-16 rounded-full bg-text-on-brand transition-transform duration-150 data-[state=checked]:translate-x-16 data-[state=checked]:bg-action-on-primary motion-reduce:transition-none" />
    </SwitchPrimitive.Root>
  );
  if (!label) return control;
  return (
    <div className={cn('flex items-center gap-6', className)}>
      {control}
      <label
        htmlFor={controlId}
        className="fga-body-default text-text-primary peer-disabled:text-text-tertiary"
      >
        {label}
      </label>
    </div>
  );
}
