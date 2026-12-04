import i18next, { t as translate, type TFunction } from 'i18next';
import {
  Ban,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  Eye,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native';

import type { StatusChipTone } from '@/components';
import { isLanguage, type Language } from '@/i18n';
import {
  formatDayMonth,
  formatDuration,
  formatShortDate,
  formatTime,
  formatWorkDays,
  parseLocalDate,
  type WeekdayName,
} from '@/i18n/format';

import type { DayStatus, LeaveType, TimesheetDaySummary } from './types';

/** Shown where a clock time or total is unknown (missing clock-out). */
export const OPEN_TIME = '––:––';
export const OPEN_TOTAL = '–:––';

const WEEKDAYS: readonly WeekdayName[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

/**
 * Day and month in lists as drawn: "28 Nov" / "28. Nov." / "28 nëntor" (Albanian writes the month out).
 */
export function formatListDate(date: Date, language?: Language): string {
  const lng = language ?? (isLanguage(i18next.language) ? i18next.language : 'en');
  return lng === 'sq' ? formatDayMonth(date, lng) : formatShortDate(date, lng);
}

/** Short weekday as drawn on timesheet rows: "Mon" / "Mo" / "Hën". */
export function dayShortName(isoDate: string, language?: Language): string {
  const date = parseLocalDate(isoDate);
  const weekday = WEEKDAYS[(date.getDay() + 6) % 7] as WeekdayName;
  return formatWorkDays([weekday], language);
}

export interface DayChip {
  label: string;
  tone: StatusChipTone;
  icon: LucideIcon;
}

/** Status of a day, most telling first: an open correction, then what still needs the employee's action. */
const STATUS_ORDER: readonly DayStatus[] = [
  // Already handled by the employee: the open request says more than the gap it fixes.
  'CORRECTION_PENDING',
  'MISSING_CLOCK_OUT',
  'INCOMPLETE',
  'NEEDS_REVIEW',
];

const STATUS_CHIPS: Record<DayStatus, { tone: StatusChipTone; icon: LucideIcon }> = {
  MISSING_CLOCK_OUT: { tone: 'danger', icon: TriangleAlert },
  INCOMPLETE: { tone: 'danger', icon: CircleAlert },
  CORRECTION_PENDING: { tone: 'warning', icon: Clock },
  NEEDS_REVIEW: { tone: 'warning', icon: Eye },
};

export function primaryStatus(statuses: readonly DayStatus[]): DayStatus | null {
  return STATUS_ORDER.find((status) => statuses.includes(status)) ?? null;
}

export function statusChip(status: DayStatus, t: TFunction<['hours', 'leave']>): DayChip {
  return { ...STATUS_CHIPS[status], label: t(`hours:status.${status}`) };
}

export function leaveChip(type: LeaveType, t: TFunction<['hours', 'leave']>): DayChip {
  return { label: t(`leave:type.${type}`), tone: 'neutral', icon: CalendarDays };
}

export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

const REQUEST_CHIPS: Record<RequestStatus, { tone: StatusChipTone; icon: LucideIcon }> = {
  PENDING: { tone: 'warning', icon: Clock },
  APPROVED: { tone: 'success', icon: CircleCheck },
  REJECTED: { tone: 'danger', icon: CircleX },
  CANCELLED: { tone: 'neutral', icon: Ban },
};

/** Status chip of a leave or correction request (Chip / Request). */
export function requestStatusChip(status: RequestStatus): DayChip {
  return { ...REQUEST_CHIPS[status], label: translate(`leave:status.${status}`) };
}

export interface DayRowModel {
  date: string;
  weekday: string;
  /** Day of month ("24"). */
  day: string;
  /** `compact`: weekend, holiday or other day off without recorded time; one caption line. */
  variant: 'full' | 'compact';
  /** "06:58 – 16:35". */
  range?: string;
  /** "Break 0:45", "Today · working", or the compact row's caption. */
  caption?: string;
  chip?: DayChip;
  total?: string;
  totalTone: 'default' | 'danger';
  today: boolean;
  /** Future days have nothing to open. */
  pressable: boolean;
  accessibilityLabel: string;
}

interface RowContext {
  t: TFunction<['hours', 'leave']>;
  timeZone?: string;
  language?: Language;
}

/**
 * Turns a backend day summary into what the week list shows. All numbers come from the server; this
 * only picks labels and formats them.
 */
export function dayRowModel(day: TimesheetDaySummary, { t, timeZone, language }: RowContext): DayRowModel {
  const date = parseLocalDate(day.date);
  const weekday = dayShortName(day.date, language);
  const base = {
    date: day.date,
    weekday,
    day: String(date.getDate()),
    today: day.kind === 'TODAY',
    pressable: day.kind !== 'FUTURE',
    totalTone: 'default' as const,
  };
  const status = primaryStatus(day.statuses);
  const hasTime = Boolean(day.firstStartAt);
  const shortDate = formatListDate(date, language);

  if (!hasTime && day.kind !== 'LEAVE' && day.kind !== 'TODAY' && !status) {
    const caption =
      day.dayType === 'HOLIDAY'
        ? t('hours:day.holiday', { date: shortDate, name: day.holidayName ?? t('hours:day.publicHoliday') })
        : day.dayType === 'WEEKEND'
          ? t('hours:day.weekend', { date: shortDate })
          : day.kind === 'FUTURE'
            ? shortDate
            : day.kind === 'OFF'
              ? t('hours:day.dayOff', { date: shortDate })
              : t('hours:day.noTime', { date: shortDate });
    return {
      ...base,
      variant: 'compact',
      caption,
      accessibilityLabel: `${weekday} ${caption}`,
    };
  }

  const missingEnd = day.statuses.includes('MISSING_CLOCK_OUT');
  const start = day.firstStartAt ? formatTime(day.firstStartAt, timeZone) : null;
  const end = day.inProgress
    ? t('hours:day.now')
    : day.lastEndAt && !missingEnd
      ? formatTime(day.lastEndAt, timeZone)
      : OPEN_TIME;
  const range = start ? `${start} – ${end}` : undefined;

  const chip = status
    ? statusChip(status, t)
    : day.leave && (day.kind === 'LEAVE' || !hasTime)
      ? leaveChip(day.leave.type, t)
      : undefined;

  const caption = chip
    ? undefined
    : day.inProgress
      ? t('hours:day.todayWorking')
      : day.breakMinutes > 0
        ? t('hours:day.break', { value: formatDuration(day.breakMinutes) })
        : day.kind === 'TODAY' && !hasTime
          ? t('hours:day.todayNothing')
          : undefined;

  const total = missingEnd
    ? OPEN_TOTAL
    : formatDuration(day.kind === 'LEAVE' && !hasTime ? day.creditedMinutes : day.workedMinutes);

  const spoken = [weekday, base.day, range, chip?.label, caption, total].filter(Boolean).join(', ');
  return {
    ...base,
    variant: 'full',
    range,
    caption,
    chip,
    total,
    totalTone: missingEnd ? 'danger' : 'default',
    accessibilityLabel: spoken,
  };
}

/** Recorded plus credited leave time: the progress the summary card shows against the target. */
export function countedMinutes(period: { workedMinutes: number; creditedMinutes: number }): number {
  return period.workedMinutes + period.creditedMinutes;
}

/** Whole percent of the target reached, for the summary card ("63 %"). */
export function percentOfTarget(counted: number, target: number): number {
  if (target <= 0) return counted > 0 ? 100 : 0;
  return Math.round((counted / target) * 100);
}

/** True when nothing at all is recorded or credited in the period: the week shows its empty state. */
export function isEmptyPeriod(days: readonly TimesheetDaySummary[]): boolean {
  return days.every(
    (day) => !day.firstStartAt && day.workedMinutes === 0 && day.creditedMinutes === 0 && !day.leave,
  );
}
