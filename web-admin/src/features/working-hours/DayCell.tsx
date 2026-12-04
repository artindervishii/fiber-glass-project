'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import type { DaySummary } from './api';
import { useDayFormat, useDurationFormat } from './format';
import { useDayState } from './WeekStrip';

export type DayCellVariant =
  | 'worked'
  | 'running'
  | 'pending'
  | 'missingClockOut'
  | 'missingEntry'
  | 'leave'
  | 'leavePending'
  | 'holiday'
  | 'off'
  | 'empty';

/** Which look a day gets in the week grid, from the backend's kind, statuses, leave and holiday only. */
export function dayCellVariant(day: DaySummary): DayCellVariant {
  if (day.statuses.includes('MISSING_CLOCK_OUT')) return 'missingClockOut';
  if (day.statuses.includes('CORRECTION_PENDING') || day.statuses.includes('NEEDS_REVIEW')) return 'pending';
  if (day.inProgress) return 'running';
  if (day.workedMinutes > 0) return 'worked';
  if (day.leave && day.leave.status === 'APPROVED') return 'leave';
  if (day.leave && day.leave.status === 'PENDING') return 'leavePending';
  if (day.dayType === 'HOLIDAY') return 'holiday';
  if (day.kind === 'OPEN') return 'missingEntry';
  if (day.dayType === 'WEEKEND' || day.kind === 'OFF') return 'off';
  return 'empty';
}

export const DAY_CELL_CLASSES: Record<DayCellVariant, string> = {
  worked: 'text-text-primary',
  running: 'bg-status-success-subtle text-status-success-text',
  pending: 'border border-status-warning text-text-primary',
  missingClockOut: 'border border-dashed border-status-danger text-status-danger-text',
  missingEntry: 'text-status-warning-text',
  leave: 'bg-accent-subtle text-admin-accent-strong',
  leavePending: 'border border-dashed border-admin-accent-border text-admin-accent-strong',
  holiday: 'bg-status-neutral-subtle text-admin-text-secondary',
  off: 'text-admin-text-tertiary',
  empty: 'text-admin-text-tertiary',
};

/**
 * One day of an employee's week in the review grid: the worked time the backend reports, or a short mark for
 * leave, a public holiday or a missing entry. The full meaning ("Tue 24 Nov: 8:10, Missing clock-out") is in the
 * accessible name and the tooltip; status is never colour alone.
 */
export function DayCell({ day, className }: { day: DaySummary; className?: string }) {
  const t = useTranslations('hours.cell');
  const dayFormat = useDayFormat();
  const { duration } = useDurationFormat();
  const state = useDayState()(day);
  const variant = dayCellVariant(day);

  let value: string;
  if (variant === 'leave' || variant === 'leavePending') value = t(`leaveShort.${day.leave!.type}`);
  else if (variant === 'holiday') value = t('holidayShort');
  else if (variant === 'missingEntry') value = t('missingEntry');
  else if (day.workedMinutes > 0 || day.inProgress) value = duration(day.workedMinutes);
  else value = '–';

  const spoken = value === '–' ? t('nothing') : value;
  const description = state
    ? t('describeState', { day: dayFormat.short(day.date), value: spoken, state: state.label })
    : t('describe', { day: dayFormat.short(day.date), value: spoken });

  return (
    <span
      title={description}
      className={cn(
        'inline-flex h-28 min-w-44 items-center justify-center gap-4 rounded-cell px-6 fga-body-default whitespace-nowrap tabular-nums',
        DAY_CELL_CLASSES[variant],
        className,
      )}
    >
      {variant === 'running' ? (
        <span aria-hidden className="size-6 shrink-0 rounded-full bg-status-live-dot" />
      ) : null}
      <span aria-hidden>{value}</span>
      <span className="sr-only">{description}</span>
    </span>
  );
}

/** The legend's sample time (8:00), drawn like a cell. */
const SAMPLE_MINUTES = 480;

const LEGEND: readonly { variant: DayCellVariant; sample: 'time' | 'leave' | 'holiday' | 'missing' }[] = [
  { variant: 'worked', sample: 'time' },
  { variant: 'running', sample: 'time' },
  { variant: 'pending', sample: 'time' },
  { variant: 'missingClockOut', sample: 'time' },
  { variant: 'missingEntry', sample: 'missing' },
  { variant: 'leave', sample: 'leave' },
  { variant: 'holiday', sample: 'holiday' },
];

/** What the marks in the grid mean; samples are drawn exactly like the cells. */
export function DayCellLegend({ className }: { className?: string }) {
  const t = useTranslations('hours');
  const { duration } = useDurationFormat();
  return (
    <ul
      aria-label={t('legend.label')}
      className={cn(
        'flex flex-wrap items-center gap-x-16 gap-y-8 fga-caption text-admin-text-secondary',
        className,
      )}
    >
      {LEGEND.map(({ variant, sample }) => (
        <li key={variant} className="flex items-center gap-6">
          <span
            aria-hidden
            className={cn(
              'inline-flex h-20 min-w-32 items-center justify-center gap-4 rounded-cell px-4 fga-caption tabular-nums',
              DAY_CELL_CLASSES[variant],
              variant === 'worked' && 'border border-admin-border-default',
            )}
          >
            {variant === 'running' ? <span className="size-6 rounded-full bg-status-live-dot" /> : null}
            {sample === 'leave'
              ? t('cell.leaveShort.ANNUAL')
              : sample === 'holiday'
                ? t('cell.holidayShort')
                : sample === 'missing'
                  ? t('cell.missingEntry')
                  : duration(SAMPLE_MINUTES)}
          </span>
          {t(`legend.${variant as 'worked'}`)}
        </li>
      ))}
    </ul>
  );
}
