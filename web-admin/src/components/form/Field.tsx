'use client';

import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, useContext, useId } from 'react';
import { cn } from '@/lib/cn';

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** The id, description and error state of the surrounding Field, for controls placed inside it. */
export function useFieldControl(): Partial<FieldContextValue> {
  return useContext(FieldContext) ?? {};
}

/**
 * Gives the controls inside it a Field's id, description and error state, for layouts that place the label
 * apart from the control (a settings row: label on the left, control on the right).
 */
export function FieldControlProvider({ value, children }: { value: FieldContextValue; children: ReactNode }) {
  return <FieldContext.Provider value={value}>{children}</FieldContext.Provider>;
}

export interface FieldProps {
  label: ReactNode;
  /** Helper text under the control ("Full time is 40 hours"). Replaced by the error while there is one. */
  hint?: ReactNode;
  /** Error text under the control, already localized. */
  error?: string;
  /** Adds a red asterisk after the label (hidden from screen readers, which hear the control's required state). */
  required?: boolean;
  /** Shows "(optional)" after the label. */
  optional?: boolean;
  /** Visually hide the label (it stays the accessible name), e.g. in filter bars. */
  hideLabel?: boolean;
  /** Text on the right of the label row, such as a counter. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Label above, control, helper or error text below (Text fields board). Controls from this folder read the
 * id and aria attributes from the field, so `<Field label="Job title"><Input /></Field>` is enough.
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  optional = false,
  hideLabel = false,
  aside,
  className,
  children,
}: FieldProps) {
  const t = useTranslations('common');
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error), required }}>
      <div className={cn('flex min-w-0 flex-col gap-6', className)}>
        <div className={cn('flex items-baseline justify-between gap-8', hideLabel && 'sr-only')}>
          <span className="flex min-w-0 items-baseline gap-2">
            <label htmlFor={id} className="fg-label-caption text-text-primary">
              {label}
              {optional ? (
                <span className="font-normal text-admin-text-tertiary"> ({t('optional')})</span>
              ) : null}
            </label>
            {/* Outside the label, so the accessible name stays the label; the control itself is required. */}
            {required ? (
              <span aria-hidden className="fg-label-caption text-status-danger-text">
                *
              </span>
            ) : null}
          </span>
          {aside}
        </div>
        {children}
        {error ? (
          <p id={errorId} className="flex items-center gap-4 fga-label text-status-danger-text">
            <CircleAlert aria-hidden className="size-12 shrink-0" strokeWidth={2} />
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="fga-caption text-admin-text-tertiary">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

/** Classes shared by text inputs, the select trigger and the textarea. */
export function controlClasses({ size = 'form' }: { size?: 'form' | 'filter' } = {}) {
  return cn(
    'flex w-full min-w-0 items-center gap-8 rounded-control border border-admin-border-input bg-surface-default',
    'fga-body-default text-text-primary transition-[border-color,box-shadow] duration-150 outline-none',
    'placeholder:text-admin-text-tertiary',
    'focus-within:border-border-focus focus-within:shadow-input-focus-ring',
    'has-[:disabled]:border-admin-border-default has-[:disabled]:bg-surface-sunken has-[:disabled]:text-admin-text-tertiary',
    'has-[[aria-invalid=true]]:border-status-danger aria-invalid:border-status-danger',
    size === 'form' ? 'h-control-form px-12' : 'h-control-default px-8',
  );
}
