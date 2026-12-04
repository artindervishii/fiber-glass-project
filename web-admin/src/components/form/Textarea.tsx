'use client';

import { type ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { useFieldControl } from './Field';

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  invalid?: boolean;
}

/** Multi-line text in the input frame (8/12 padding). Pair with a Field `hint` for "96 of 500 characters". */
export function Textarea({
  invalid,
  className,
  id,
  required,
  rows = 3,
  'aria-describedby': describedBy,
  ...props
}: TextareaProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field.invalid ?? false;
  return (
    <textarea
      id={id ?? field.id}
      rows={rows}
      required={required ?? field.required}
      aria-invalid={isInvalid || undefined}
      aria-describedby={describedBy ?? field.describedBy}
      className={cn(
        'w-full min-w-0 resize-y rounded-control border border-admin-border-input bg-surface-default px-12 py-8',
        'fga-body-default text-text-primary transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-admin-text-tertiary',
        'focus:border-border-focus focus:shadow-input-focus-ring',
        'disabled:border-admin-border-default disabled:bg-surface-sunken disabled:text-admin-text-tertiary',
        'aria-invalid:border-status-danger',
        className,
      )}
      {...props}
    />
  );
}
