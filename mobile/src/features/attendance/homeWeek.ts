import type { WeekStrandDay } from '@/components';
import { formatDuration, formatWeekdayShort, parseLocalDate } from '@/i18n/format';

import type { DerivedAttendance, LiveTotals } from './derive';

export type HomePhase = 'notWorking' | 'working' | 'onBreak' | 'dayCompleted';

export function homePhase(derived: DerivedAttendance): HomePhase {
  if (derived.state === 'WORKING') return 'working';
  if (derived.state === 'ON_BREAK') return 'onBreak';
  return derived.lastCompleted ? 'dayCompleted' : 'notWorking';
}

export type WeekDay = { date: string; kind: string; workedMinutes: number; creditedMinutes: number };

export interface HomeWeek {
  days: WeekStrandDay[];
  totalMinutes: number;
  targetMinutes: number;
}

export interface HomeWeekLabels {
  today: string;
  leave: string;
  open: string;
  hours: (value: string) => string;
  day: (day: string, value: string) => string;
}

/**
 * The strand's seven days from the server's week, with the live minutes on the day they count toward: the
 * totals day (`DerivedAttendance.totalsDay`). After midnight a session that is still open, or that this
 * phone stopped and has not sent yet, belongs to the day it started; the calendar day shows only its own
 * work, so nothing is counted twice.
 */
export function homeWeek(
  source: { days: readonly WeekDay[]; targetMinutes: number },
  model: { derived: DerivedAttendance; totals: LiveTotals; phase: HomePhase },
  labels: HomeWeekLabels,
): HomeWeek {
  const { today, totalsDay } = model.derived;
  const liveMin = Math.floor(model.totals.workedTodaySec / 60);
  const workedOn = (day: WeekDay) => (day.date === totalsDay ? liveMin : day.workedMinutes);
  const running = model.phase === 'working' || model.phase === 'onBreak';
  const totalMinutes = source.days.reduce((sum, day) => sum + workedOn(day) + day.creditedMinutes, 0);
  const days = source.days.map<WeekStrandDay>((day) => {
    const weekday = formatWeekdayShort(parseLocalDate(day.date));
    const worked = workedOn(day);
    const recorded: WeekStrandDay = {
      key: day.date,
      label: weekday,
      kind: 'recorded',
      value: formatDuration(worked),
      accessibilityLabel: labels.day(weekday, labels.hours(formatDuration(worked))),
    };
    if (day.date === today) {
      // Today is live only while its own work runs or just finished; an open session from yesterday is not.
      const live = totalsDay === today;
      const active = live && running;
      const done = live && model.phase === 'dayCompleted';
      if (done) return recorded;
      const value = active || worked > 0 ? formatDuration(worked) : labels.today;
      return {
        ...recorded,
        kind: 'today',
        value,
        accessibilityLabel: labels.day(weekday, active || worked > 0 ? labels.hours(value) : labels.today),
      };
    }
    // An earlier day still taking live minutes (its session crossed midnight) shows them as recorded work,
    // whatever the server called the day when it last answered; open days and leave keep their own label.
    if (day.date === totalsDay && worked > 0 && day.kind !== 'OPEN' && day.kind !== 'LEAVE') return recorded;
    switch (day.kind) {
      case 'RECORDED':
        return recorded;
      case 'LEAVE':
        return {
          key: day.date,
          label: weekday,
          kind: 'leave',
          value: labels.leave,
          accessibilityLabel: labels.day(weekday, labels.leave),
        };
      case 'OPEN':
        return {
          key: day.date,
          label: weekday,
          kind: 'attention',
          value: labels.open,
          accessibilityLabel: labels.day(weekday, labels.open),
        };
      case 'OFF':
        return worked > 0 ? recorded : { key: day.date, label: weekday, kind: 'off' };
      default:
        return { key: day.date, label: weekday, kind: 'future' };
    }
  });
  return { days, totalMinutes, targetMinutes: source.targetMinutes };
}
