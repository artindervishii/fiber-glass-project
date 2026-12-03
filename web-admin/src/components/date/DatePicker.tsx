'use client';

import { CalendarDays } from 'lucide-react';
import { useTimeZone, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from '../form/Field';
import { Popover, PopoverContent, PopoverTrigger } from '../overlay/Popover';
import { formatDisplayDate, type IsoDate, startOfMonthIso, todayIn } from './dates';
import { MonthGrid } from './MonthGrid';

export interface DatePickerProps {
  value: IsoDate | undefined;
  onValueChange: (value: IsoDate) => void;
  placeholder?: string;
  size?: 'form' | 'filter';
  disabled?: boolean;
  isDisabled?: (day: IsoDate) => boolean;
  'aria-label'?: string;
  className?: string;
}

/** A single day: a field showing DD.MM.YYYY that opens a month grid. */
export function DatePicker({
  value,
  onValueChange,
  placeholder,
  size = 'form',
  disabled,
  isDisabled,
  className,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const t = useTranslations('common.date');
  const timeZone = useTimeZone() ?? 'UTC';
  const field = useFieldControl();
  const today = todayIn(timeZone);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonthIso(value ?? today));
  const [focusedDay, setFocusedDay] = useState(value ?? today);

  function onOpenChange(next: boolean) {
    if (next) {
      setMonth(startOfMonthIso(value ?? today));
      setFocusedDay(value ?? today);
    }
    setOpen(next);
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={field.id}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={field.describedBy}
          aria-haspopup="dialog"
          className={cn(
            controlClasses({ size }),
            'justify-between text-left focus-visible:border-border-focus focus-visible:shadow-input-focus-ring',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-admin-text-tertiary',
            field.invalid && 'border-status-danger',
            className,
          )}
        >
          <span className={cn('tabular-nums', !value && 'text-admin-text-tertiary')}>
            {value ? formatDisplayDate(value) : (placeholder ?? t('pick'))}
          </span>
          <CalendarDays
            aria-hidden
            className="size-16 shrink-0 text-admin-text-tertiary"
            strokeWidth={1.75}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent label={ariaLabel ?? t('pick')} className="w-auto p-12">
        <MonthGrid
          month={month}
          onMonthChange={setMonth}
          focusedDay={focusedDay}
          onFocusedDayChange={setFocusedDay}
          selected={value}
          today={today}
          isDisabled={isDisabled}
          autoFocus={open}
          onSelect={(day) => {
            onValueChange(day);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
