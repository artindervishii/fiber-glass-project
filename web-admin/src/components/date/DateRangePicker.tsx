'use client';

import { CalendarDays } from 'lucide-react';
import { useTimeZone, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '../button/Button';
import { controlClasses, useFieldControl } from '../form/Field';
import { Popover, PopoverContent, PopoverTrigger } from '../overlay/Popover';
import {
  type DateRange,
  formatDisplayDate,
  type IsoDate,
  matchingPreset,
  presetRange,
  RANGE_PRESETS,
  type RangePreset,
  startOfMonthIso,
  todayIn,
} from './dates';
import { MonthGrid } from './MonthGrid';

export interface DateRangePickerProps {
  value: DateRange | undefined;
  onValueChange: (value: DateRange) => void;
  presets?: readonly RangePreset[];
  size?: 'form' | 'filter';
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

/**
 * A period: "01.11.2026 – 30.11.2026" opening presets on the left (Today, This week, This month, Last
 * month, This quarter, Custom) and a month grid. The first click starts a custom range, the second ends it.
 */
export function DateRangePicker({
  value,
  onValueChange,
  presets = RANGE_PRESETS,
  size = 'filter',
  disabled,
  className,
  'aria-label': ariaLabel,
}: DateRangePickerProps) {
  const t = useTranslations('common.date');
  const timeZone = useTimeZone() ?? 'UTC';
  const field = useFieldControl();
  const today = todayIn(timeZone);
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<IsoDate | undefined>(undefined);
  const [hovered, setHovered] = useState<IsoDate | undefined>(undefined);
  const [month, setMonth] = useState(() => startOfMonthIso(value?.from ?? today));
  const [focusedDay, setFocusedDay] = useState(value?.from ?? today);
  const activePreset = draftStart ? undefined : matchingPreset(value, today);

  function onOpenChange(next: boolean) {
    if (next) {
      setMonth(startOfMonthIso(value?.from ?? today));
      setFocusedDay(value?.from ?? today);
      setDraftStart(undefined);
    }
    setOpen(next);
  }

  function choose(range: DateRange) {
    onValueChange(range);
    setDraftStart(undefined);
    setOpen(false);
  }

  function onSelectDay(day: IsoDate) {
    if (!draftStart) {
      setDraftStart(day);
      return;
    }
    choose(day < draftStart ? { from: day, to: draftStart } : { from: draftStart, to: day });
  }

  const shownRange: Partial<DateRange> | undefined = draftStart
    ? { from: draftStart, to: hovered && hovered >= draftStart ? hovered : draftStart }
    : value;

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
            'w-auto justify-between gap-8 text-left focus-visible:border-border-focus focus-visible:shadow-input-focus-ring',
            className,
          )}
        >
          <CalendarDays
            aria-hidden
            className="size-16 shrink-0 text-admin-text-tertiary"
            strokeWidth={1.75}
          />
          <span className={cn('whitespace-nowrap tabular-nums', !value && 'text-admin-text-tertiary')}>
            {value ? `${formatDisplayDate(value.from)} – ${formatDisplayDate(value.to)}` : t('pickRange')}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent label={ariaLabel ?? t('pickRange')} className="flex w-auto flex-col tablet:flex-row">
        <ul className="flex flex-row flex-wrap gap-2 border-b border-admin-border-default p-8 tablet:flex-col tablet:border-r tablet:border-b-0">
          {presets.map((preset) => (
            <li key={preset}>
              <Button
                variant="ghost"
                size="small"
                aria-pressed={activePreset === preset}
                onClick={() => choose(presetRange(preset, today))}
                className={cn(
                  'w-full justify-start',
                  activePreset === preset && 'bg-surface-sunken font-semibold text-text-primary',
                )}
              >
                {t(`presets.${preset}`)}
              </Button>
            </li>
          ))}
          <li>
            <Button
              variant="ghost"
              size="small"
              aria-pressed={value !== undefined && activePreset === undefined}
              className={cn(
                'w-full justify-start',
                value !== undefined &&
                  activePreset === undefined &&
                  'bg-surface-sunken font-semibold text-text-primary',
              )}
              onClick={() => setDraftStart(undefined)}
            >
              {t('presets.custom')}
            </Button>
          </li>
        </ul>
        <div className="p-12" onMouseLeave={() => setHovered(undefined)}>
          <MonthGrid
            month={month}
            onMonthChange={setMonth}
            focusedDay={focusedDay}
            onFocusedDayChange={(day) => {
              setFocusedDay(day);
              setHovered(day);
            }}
            range={shownRange}
            today={today}
            autoFocus={open}
            onSelect={onSelectDay}
          />
          {draftStart ? (
            <p className="mt-8 fga-caption text-admin-text-tertiary" aria-live="polite">
              {t('pickEnd', { start: formatDisplayDate(draftStart) })}
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
