'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { type DayOfWeek, WEEK_DAYS, type WorkSchedule } from './api';
import { durationText } from './fields';

/** 1 January 2024 was a Monday: day `index` of that week names the weekday. */
const MONDAY = Date.UTC(2024, 0, 1);

export function useWeekdayName(): (day: DayOfWeek, width: 'short' | 'long') => string {
  const format = useFormatter();
  return useCallback(
    (day, width) =>
      format.dateTime(new Date(MONDAY + WEEK_DAYS.indexOf(day) * 86_400_000), {
        weekday: width,
        timeZone: 'UTC',
      }),
    [format],
  );
}

/** "40 h", "37:30 h": a length of working time as the settings pages show it. */
export function hoursText(minutes: number, unit: string): string {
  return minutes % 60 === 0 ? `${minutes / 60} ${unit}` : `${durationText(minutes)} ${unit}`;
}

/** How a schedule reads in the table: its working days, their start and end, and the target of each. */
export function useScheduleText() {
  const t = useTranslations('settings.workingTime.schedules');
  const tUnits = useTranslations('settings.units');
  const weekday = useWeekdayName();
  return useCallback(
    (schedule: WorkSchedule) => {
      const working = WEEK_DAYS.filter((day) =>
        schedule.days.some((d) => d.dayOfWeek === day && d.targetMinutes > 0),
      );
      const indexes = working.map((day) => WEEK_DAYS.indexOf(day));
      const contiguous = indexes.every((index, i) => i === 0 || index === indexes[i - 1]! + 1);
      const first = working[0];
      const last = working[working.length - 1];
      const days =
        !first || !last
          ? t('noDays')
          : contiguous && working.length >= 3
            ? t('dayRange', { from: weekday(first, 'short'), to: weekday(last, 'short') })
            : working.map((day) => weekday(day, 'short')).join(', ');
      const workingDays = schedule.days.filter((d) => d.targetMinutes > 0);
      const shifts = new Set(
        workingDays.map((d) =>
          d.startTime && d.endTime ? t('timeRange', { start: d.startTime, end: d.endTime }) : '',
        ),
      );
      const [onlyShift] = [...shifts];
      // Absent when no day has times; "Different times" when the days differ (or only some have times).
      const times = shifts.size > 1 ? t('timesVary') : onlyShift || undefined;
      const targets = new Set(workingDays.map((d) => d.targetMinutes));
      const [only] = [...targets];
      const daily =
        only === undefined ? '—' : targets.size === 1 ? hoursText(only, tUnits('hours')) : t('varies');
      return { days, times, daily, weekly: hoursText(schedule.weeklyMinutes, tUnits('hours')) };
    },
    [t, tUnits, weekday],
  );
}
