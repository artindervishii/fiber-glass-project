'use client';

import { useState } from 'react';
import { useFieldControl } from '@/components/form/Field';
import { cn } from '@/lib/cn';

export const CODE_LENGTH = 6;

/** Keeps the digits of what was typed or pasted ("492 039" → "492039"), at most six. */
export function normalizeCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

export interface CodeInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

/**
 * Six code boxes (51×56, as drawn) over one real input, so typing, pasting, the phone's one-time-code
 * autofill and screen readers all deal with a single field. Takes its id and aria attributes from a Field.
 */
export function CodeInput({ value, onChange, disabled = false, invalid, autoFocus }: CodeInputProps) {
  const field = useFieldControl();
  const [focused, setFocused] = useState(false);
  const isInvalid = invalid ?? field.invalid ?? false;
  const active = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <div className="relative flex gap-12">
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            'flex h-56 min-w-0 flex-1 items-center justify-center rounded-menu border border-admin-border-input bg-surface-default fga-heading-page text-text-primary tabular-nums transition-[border-color,box-shadow]',
            focused && index === active && 'border-border-focus shadow-input-focus-ring',
            isInvalid && 'border-status-danger',
            disabled && 'border-admin-border-default bg-surface-sunken text-admin-text-tertiary',
          )}
        >
          {value[index] ?? ''}
        </span>
      ))}
      <input
        id={field.id}
        aria-describedby={field.describedBy}
        aria-invalid={isInvalid || undefined}
        required={field.required}
        value={value}
        onChange={(event) => onChange(normalizeCode(event.target.value))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSelect={(event) => {
          const input = event.currentTarget;
          input.setSelectionRange(input.value.length, input.value.length);
        }}
        disabled={disabled}
        autoFocus={autoFocus}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        spellCheck={false}
        className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-not-allowed"
      />
    </div>
  );
}
