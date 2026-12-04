'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback } from 'react';
import { type StatusTone, StatusMark } from '@/components/feedback/StatusBadge';
import { cn } from '@/lib/cn';
import type { DaySummary, DayStatus } from './api';
import { progressRatio, useClockTime, useDayFormat, useDurationFormat } from './format';

/** Most urgent first: the one a reviewer has to act on is the one a day shows. */
const STATUS_ORDER: readonly DayStatus[] = [
  'MISSING_CLOCK_OUT',
  'NEEDS_REVIEW',
  'INCOMPLETE',
  'CORRECTION_PENDING',
];
const STATUS_TONE: Record<DayStatus, StatusTone> = {
  MISSING_CLOCK_OUT: 'danger',
  NEEDS_REVIEW: 'warning',
  INCOMPLETE: 'warning',
  CORRECTION_PENDING: 'info',
};

export interface DayState {
  label: string;
  tone: StatusTone;
  /** A status someone has to act on (missing clock-out, review, incomplete). */
  attention: boolean;
}

/** What a day's marker says, from the backend's kind, statuses, leave and holiday. */
export function useDayState(): (day: DaySummary) => DayState | undefined {
  const t = useTranslations('hours.day');
  const tStatus = useTranslations('common.status');
  return useCallback(
    (day: DaySummary): DayState | undefined => {
      const status = STATUS_ORDER.find((s) => day.statuses.includes(s));
      if (status) {
        return {
          label: t(`statuses.${status}`),
          tone: STATUS_TONE[status],
          attention: status !== 'CORRECTION_PENDING',
        };
      }
      if (day.inProgress) return { label: t('inProgress'), tone: 'success', attention: false };
      if (day.leave) {
        const pending = day.leave.status === 'PENDING';
        return {
          label: pending
            ? t('leavePending', { type: t(`leave.${day.leave.type}`) })
            : t(`leave.${day.leave.type}`),
          tone: pending ? 'warning' : 'info',
          attention: false,
        };
      }
      if (day.dayType === 'HOLIDAY')
        return { label: day.holidayName ?? t('holiday'), tone: 'neutral', attention: false };
      if (day.dayType === 'WEEKEND') return { label: t('weekend'), tone: 'neutral', attention: false };
      if (day.kind === 'OFF') return { label: t('dayOff'), tone: 'neutral', attention: false };
      if (day.kind === 'OPEN') return { label: t('noRecord'), tone: 'warning', attention: false };
      if (day.kind === 'RECORDED' && day.lastEndAt)
        return { label: tStatus('FINISHED'), tone: 'neutral', attention: false };
      return undefined;
    },
    [t, tStatus],
  );
}

/**
 * Seven day tiles of a week (Monday first): worked time, first and last clock times in the employee's zone and
 * the day's marker. Each tile opens the day.
 */
export function WeekStrip({
  days,
  timeZone,
  hrefFor,
  selected,
  label,
  className,
}: {
  days: readonly DaySummary[];
  timeZone: string;
  hrefFor: (date: string) => Route;
  selected?: string;
  label: string;
  className?: string;
}) {
  return (
    <ol
      aria-label={label}
      className={cn('grid grid-cols-2 gap-8 tablet:grid-cols-4 desktop:grid-cols-7', className)}
    >
      {days.map((day) => (
        <li key={day.date} className="min-w-0">
          <DayTile day={day} timeZone={timeZone} href={hrefFor(day.date)} selected={day.date === selected} />
        </li>
      ))}
    </ol>
  );
}

function DayTile({
  day,
  timeZone,
  href,
  selected,
}: {
  day: DaySummary;
  timeZone: string;
  href: Route;
  selected: boolean;
}) {
  const t = useTranslations('hours.day');
  const dayFormat = useDayFormat();
  const { duration } = useDurationFormat();
  const clock = useClockTime();
  const state = useDayState()(day);
  const today = day.kind === 'TODAY';
  const value =
    day.workedMinutes > 0 || day.inProgress
      ? duration(day.workedMinutes)
      : day.creditedMinutes > 0
        ? duration(day.creditedMinutes)
        : '—';
  let times: ReactNode = null;
  if (day.firstStartAt) {
    const start = clock(day.firstStartAt, timeZone);
    // A past session that was never ended has no end time to show; only a running one ends "now".
    if (day.inProgress) times = `${start} – ${t('now')}`;
    else if (day.lastEndAt) times = `${start} – ${clock(day.lastEndAt, timeZone)}`;
    else times = t('since', { time: start });
  } else if (day.targetMinutes > 0 && day.kind === 'FUTURE') {
    times = t('target', { time: duration(day.targetMinutes) });
  }
  // A leave day shows its credited time; the meter follows whichever figure is shown.
  const ratio = progressRatio(
    day.workedMinutes > 0 || day.inProgress ? day.workedMinutes : day.creditedMinutes,
    day.targetMinutes,
  );

  return (
    <Link
      href={href}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex h-full min-w-0 flex-col gap-4 rounded-control border bg-surface-default p-12 outline-none',
        'transition-colors duration-150 hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring',
        selected
          ? 'border-action-primary ring-1 ring-action-primary ring-inset'
          : state?.attention
            ? 'border-status-warning'
            : 'border-admin-border-default',
        (day.dayType === 'WEEKEND' || day.kind === 'OFF') && !day.firstStartAt && 'bg-admin-surface-subtle',
      )}
    >
      <span className="flex items-baseline justify-between gap-4 fga-label text-admin-text-tertiary">
        <span className="truncate">{dayFormat.short(day.date)}</span>
        {today ? <span className="fga-caption text-text-accent">{t('today')}</span> : null}
      </span>
      <span className="fga-heading-section text-text-primary tabular-nums">{value}</span>
      <span className="truncate fga-caption text-admin-text-tertiary tabular-nums">{times ?? ' '}</span>
      {day.targetMinutes > 0 && (day.kind === 'RECORDED' || day.kind === 'TODAY') ? (
        <span aria-hidden className="mt-2 h-4 overflow-hidden rounded-cell bg-surface-sunken">
          <span
            className="block h-full rounded-cell bg-action-primary"
            style={{ width: `${ratio * 100}%` }}
          />
        </span>
      ) : null}
      <span className="mt-2 min-h-16">
        {state ? (
          <StatusMark tone={state.tone} className="fga-caption">
            {state.label}
          </StatusMark>
        ) : null}
      </span>
    </Link>
  );
}

/** A thin progress bar for a figure against its target (both from the backend). */
export function Meter({ ratio, label, className }: { ratio: number; label: string; className?: string }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn('block h-6 overflow-hidden rounded-cell bg-surface-sunken', className)}
    >
      <span className="block h-full rounded-cell bg-action-primary" style={{ width: `${clamped * 100}%` }} />
    </span>
  );
}
