'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import {
  addDaysIso,
  addMonthsIso,
  type DateRange,
  inRange,
  type IsoDate,
  isSameMonth,
  monthGrid,
  startOfMonthIso,
  toDate,
  weekDays,
} from './dates';

export interface MonthGridProps {
  /** Any day of the month shown. */
  month: IsoDate;
  onMonthChange: (month: IsoDate) => void;
  /** The day that holds keyboard focus. */
  focusedDay: IsoDate;
  onFocusedDayChange: (day: IsoDate) => void;
  onSelect?: (day: IsoDate) => void;
  selected?: IsoDate;
  range?: Partial<DateRange>;
  today?: IsoDate;
  isDisabled?: (day: IsoDate) => boolean;
  /** Content under the day number (presence marks on a profile calendar). */
  renderDay?: (day: IsoDate) => ReactNode;
  /** Move DOM focus to the focused day (after keyboard navigation inside the grid). */
  autoFocus?: boolean;
  className?: string;
}

/**
 * A month as a grid (Date range picker and Month calendar boards): Monday first, the range in Accent/Subtle,
 * the selected days as navy circles. Arrow keys move by day and week, PageUp/PageDown by month.
 */
export function MonthGrid({
  month,
  onMonthChange,
  focusedDay,
  onFocusedDayChange,
  onSelect,
  selected,
  range,
  today,
  isDisabled,
  renderDay,
  autoFocus = false,
  className,
}: MonthGridProps) {
  const t = useTranslations('common.date');
  const format = useFormatter();
  const gridRef = useRef<HTMLTableElement>(null);
  const weeks = monthGrid(month);

  useEffect(() => {
    if (!autoFocus) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusedDay}"]`)?.focus();
  }, [autoFocus, focusedDay]);

  function moveFocus(day: IsoDate) {
    onFocusedDayChange(day);
    if (!isSameMonth(day, month)) onMonthChange(startOfMonthIso(day));
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: IsoDate) {
    const moves: Record<string, () => IsoDate> = {
      ArrowLeft: () => addDaysIso(day, -1),
      ArrowRight: () => addDaysIso(day, 1),
      ArrowUp: () => addDaysIso(day, -7),
      ArrowDown: () => addDaysIso(day, 7),
      PageUp: () => addMonthsIso(day, -1),
      PageDown: () => addMonthsIso(day, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveFocus(move());
  }

  const navButton =
    'inline-flex size-control-small items-center justify-center rounded-control text-admin-text-secondary outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring [&_svg]:size-16';

  return (
    <div className={cn('flex flex-col gap-8', className)}>
      <div className="flex items-center justify-between">
        <button
          type="button"
          className={navButton}
          aria-label={t('previousMonth')}
          onClick={() => onMonthChange(addMonthsIso(month, -1))}
        >
          <ChevronLeft aria-hidden strokeWidth={1.75} />
        </button>
        <p className="fga-body-strong text-text-primary" aria-live="polite">
          {format.dateTime(toDate(month), { month: 'long', year: 'numeric' })}
        </p>
        <button
          type="button"
          className={navButton}
          aria-label={t('nextMonth')}
          onClick={() => onMonthChange(addMonthsIso(month, 1))}
        >
          <ChevronRight aria-hidden strokeWidth={1.75} />
        </button>
      </div>
      <table ref={gridRef} role="grid" className="w-full border-collapse">
        <thead>
          <tr>
            {weekDays().map((day) => (
              <th key={day.toISOString()} scope="col" className="h-28 fga-label text-admin-text-tertiary">
                <abbr title={format.dateTime(day, { weekday: 'long' })} className="no-underline">
                  {format.dateTime(day, { weekday: 'narrow' })}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const outside = !isSameMonth(day, month);
                const isEndpoint = day === selected || day === range?.from || day === range?.to;
                const between = inRange(day, range) && !isEndpoint;
                const disabled = isDisabled?.(day) ?? false;
                return (
                  <td
                    key={day}
                    aria-selected={isEndpoint || between}
                    className={cn(
                      'p-0 text-center',
                      between && 'bg-accent-subtle',
                      range?.from &&
                        range.to &&
                        day === range.from &&
                        range.from !== range.to &&
                        'rounded-l-control bg-accent-subtle',
                      range?.from &&
                        range.to &&
                        day === range.to &&
                        range.from !== range.to &&
                        'rounded-r-control bg-accent-subtle',
                    )}
                  >
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === focusedDay ? 0 : -1}
                      disabled={disabled}
                      aria-current={day === today ? 'date' : undefined}
                      aria-label={format.dateTime(toDate(day), { dateStyle: 'full' })}
                      onClick={() => {
                        onFocusedDayChange(day);
                        onSelect?.(day);
                      }}
                      onKeyDown={(event) => onKeyDown(event, day)}
                      className={cn(
                        'mx-auto inline-flex size-32 flex-col items-center justify-center rounded-control fga-body-default tabular-nums outline-none',
                        'hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:text-text-disabled disabled:line-through',
                        outside ? 'text-text-disabled' : 'text-text-primary',
                        day === today &&
                          !isEndpoint &&
                          'font-medium ring-1 ring-admin-border-strong ring-inset',
                        isEndpoint &&
                          'bg-action-primary font-medium text-action-on-primary hover:bg-action-primary-pressed',
                      )}
                    >
                      {toDate(day).getDate()}
                      {renderDay?.(day)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
