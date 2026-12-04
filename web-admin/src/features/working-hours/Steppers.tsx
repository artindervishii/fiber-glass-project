'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { addDaysIso, addMonthsIso } from '@/components/date/dates';
import { useDayFormat } from './format';

/** "‹ November 2026 ›" with a Today button; `month` is YYYY-MM. */
export function MonthStepper({
  month,
  current,
  onChange,
  noLaterThanCurrent = false,
}: {
  month: string;
  /** This month (YYYY-MM) in the relevant time zone; offers the jump back. */
  current: string;
  onChange: (month: string) => void;
  /** Turns off Next at the current month (nothing later is recorded). */
  noLaterThanCurrent?: boolean;
}) {
  const t = useTranslations('common.date');
  const day = useDayFormat();
  const step = (months: number) => onChange(addMonthsIso(`${month}-01`, months).slice(0, 7));
  return (
    <Stepper
      label={day.month(`${month}-01`)}
      previous={
        <IconButton
          label={t('previousMonth')}
          icon={<ChevronLeft strokeWidth={1.75} />}
          onClick={() => step(-1)}
        />
      }
      next={
        <IconButton
          label={t('nextMonth')}
          icon={<ChevronRight strokeWidth={1.75} />}
          onClick={() => step(1)}
          disabled={noLaterThanCurrent && month >= current}
        />
      }
      today={
        month !== current ? (
          <Button size="small" onClick={() => onChange(current)}>
            {t('thisMonth')}
          </Button>
        ) : null
      }
    />
  );
}

/** "‹ Week 48 · 23 – 29 Nov 2026 ›" with a This week button; `weekStart` is a Monday. */
export function WeekStepper({
  weekStart,
  isoWeek,
  current,
  onChange,
  noLaterThanCurrent = false,
}: {
  weekStart: string;
  isoWeek?: number;
  /** The Monday of this week; offers the jump back. */
  current: string;
  onChange: (weekStart: string) => void;
  /** Turns off Next at the current week (later weeks can't be reviewed yet). */
  noLaterThanCurrent?: boolean;
}) {
  const t = useTranslations('hours.week');
  const tDate = useTranslations('common.date');
  const day = useDayFormat();
  const range = day.span(weekStart, addDaysIso(weekStart, 6));
  return (
    <Stepper
      label={isoWeek ? t('label', { week: isoWeek, range }) : range}
      previous={
        <IconButton
          label={t('previous')}
          icon={<ChevronLeft strokeWidth={1.75} />}
          onClick={() => onChange(addDaysIso(weekStart, -7))}
        />
      }
      next={
        <IconButton
          label={t('next')}
          icon={<ChevronRight strokeWidth={1.75} />}
          onClick={() => onChange(addDaysIso(weekStart, 7))}
          disabled={noLaterThanCurrent && weekStart >= current}
        />
      }
      today={
        weekStart !== current ? (
          <Button size="small" onClick={() => onChange(current)}>
            {tDate('thisWeek')}
          </Button>
        ) : null
      }
    />
  );
}

function Stepper({
  label,
  previous,
  next,
  today,
}: {
  label: string;
  previous: ReactNode;
  next: ReactNode;
  today: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-8">
      <div className="flex items-center gap-4">
        {previous}
        <p
          aria-live="polite"
          className="min-w-0 px-4 fga-heading-card whitespace-nowrap text-text-primary tabular-nums"
        >
          {label}
        </p>
        {next}
      </div>
      {today}
    </div>
  );
}
