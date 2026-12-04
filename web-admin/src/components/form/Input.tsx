'use client';

import { Eye, EyeOff, Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentPropsWithRef, type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from './Field';

export interface InputProps extends Omit<ComponentPropsWithRef<'input'>, 'size'> {
  /** 36 px in forms, 32 px in filter bars. */
  size?: 'form' | 'filter';
  /** Icon before the value (16 px, tertiary). */
  leadingIcon?: ReactNode;
  /** Unit or control after the value ("h", a visibility toggle). */
  trailing?: ReactNode;
  invalid?: boolean;
  containerClassName?: string;
}

/** A text input in the drawn frame. Inside a Field it takes the field's id, description and error state. */
export function Input({
  size = 'form',
  leadingIcon,
  trailing,
  invalid,
  className,
  containerClassName,
  id,
  required,
  'aria-describedby': describedBy,
  ...props
}: InputProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field.invalid ?? false;
  return (
    <div className={cn(controlClasses({ size }), containerClassName)}>
      {leadingIcon ? (
        <span aria-hidden className="flex shrink-0 text-admin-text-tertiary [&_svg]:size-16">
          {leadingIcon}
        </span>
      ) : null}
      <input
        id={id ?? field.id}
        required={required ?? field.required}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy ?? field.describedBy}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-admin-text-tertiary disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      {trailing ? (
        <span className="flex shrink-0 items-center text-admin-text-tertiary">{trailing}</span>
      ) : null}
    </div>
  );
}

/** Password input with a show/hide toggle; the value is never logged or stored by the component. */
export function PasswordInput({ leadingIcon, ...props }: Omit<InputProps, 'type' | 'trailing'>) {
  const t = useTranslations('common.password');
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      leadingIcon={leadingIcon}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('hide') : t('show')}
          aria-pressed={visible}
          className="-mr-4 flex size-28 items-center justify-center rounded-control text-admin-text-tertiary outline-none hover:text-text-primary focus-visible:shadow-focus-ring [&_svg]:size-16"
        >
          {visible ? <EyeOff aria-hidden strokeWidth={1.75} /> : <Eye aria-hidden strokeWidth={1.75} />}
        </button>
      }
    />
  );
}

export interface SearchInputProps extends Omit<InputProps, 'type' | 'leadingIcon' | 'trailing' | 'onChange'> {
  value: string;
  onValueChange: (value: string) => void;
}

/** Search field with a magnifier and a clear button once there is text. */
export function SearchInput({ value, onValueChange, size = 'filter', ...props }: SearchInputProps) {
  const t = useTranslations('common.actions');
  return (
    <Input
      {...props}
      size={size}
      type="search"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      leadingIcon={<Search strokeWidth={1.75} />}
      className="[&::-webkit-search-cancel-button]:hidden"
      trailing={
        value ? (
          <button
            type="button"
            onClick={() => onValueChange('')}
            aria-label={t('clear')}
            className="-mr-4 flex size-24 items-center justify-center rounded-control outline-none hover:text-text-primary focus-visible:shadow-focus-ring [&_svg]:size-16"
          >
            <X aria-hidden strokeWidth={1.75} />
          </button>
        ) : null
      }
    />
  );
}
