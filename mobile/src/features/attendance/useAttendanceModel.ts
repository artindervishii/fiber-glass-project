import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import type { WeekStrandDay } from '@/components';
import { useCurrentUser } from '@/features/auth';
import { useTimesheetWeek } from '@/features/hours/api';
import { weekStartOf } from '@/features/hours/period';
import { useMyProfile } from '@/features/profile/api';
import { formatDuration, formatWeekdayShort, parseLocalDate } from '@/i18n/format';
import { UNSENT_STATUSES } from '@/offline/outbox';
import { useOfflineStore } from '@/offline/store';

import { deriveAttendance, liveTotals, type DerivedAttendance, type LiveTotals } from './derive';
import { computeFlags, type FlagState } from './flags';
import { deviceTimeZone } from './timeZone';
import { useNow } from './useNow';

export type HomePhase = 'notWorking' | 'working' | 'onBreak' | 'dayCompleted';

/** How the current day's entries stand with the server. */
export type SyncBadge = 'none' | 'onDevice' | 'waiting' | 'failed';

export interface AttendanceModel {
  nowMs: number;
  timeZone: string;
  derived: DerivedAttendance;
  totals: LiveTotals;
  flags: FlagState;
  phase: HomePhase;
  online: boolean;
  sync: SyncBadge;
  /** Device time of the snapshot, for "Job site from last sync · 06:48". */
  snapshotAtMs: number | null;
  statusLoaded: boolean;
  /** The saved server status is from today; one from an earlier day says nothing about today's work. */
  statusToday: boolean;
}

export function useEmployeeTimeZone(): string {
  const profile = useMyProfile();
  return profile.data?.timeZone ?? deviceTimeZone();
}

/** Everything Home shows, recomputed from timestamps every second while the timer runs. */
export function useAttendanceModel(): AttendanceModel {
  const { snapshot, events, online, lastOutcome } = useOfflineStore(
    useShallow((s) => ({
      snapshot: s.snapshot,
      events: s.events,
      online: s.online,
      lastOutcome: s.lastOutcome,
    })),
  );
  const timeZone = useEmployeeTimeZone();
  // Tick fast only while a timer is visible.
  const running =
    (snapshot !== null && snapshot.status.state !== 'NOT_WORKING') ||
    events.some((e) => UNSENT_STATUSES.includes(e.status));
  const nowMs = useNow(running ? 1000 : 30_000);
  const minute = Math.floor(nowMs / 60_000);

  const derived = useMemo(
    () => deriveAttendance({ snapshot, events, nowMs: minute * 60_000, timeZone }),
    [snapshot, events, minute, timeZone],
  );
  const totals = liveTotals(derived, nowMs);
  const flags = computeFlags(derived, totals);

  let phase: HomePhase;
  if (derived.state === 'WORKING') phase = 'working';
  else if (derived.state === 'ON_BREAK') phase = 'onBreak';
  else phase = derived.lastCompleted ? 'dayCompleted' : 'notWorking';

  const relevantSince = derived.session?.startMs ?? derived.lastCompleted?.startMs;
  const dayEvents = relevantSince
    ? events.filter((e) => e.occurredAtMs + derived.offsetMs >= relevantSince - 60_000)
    : [];
  let sync: SyncBadge = 'none';
  if (dayEvents.some((e) => e.status === 'FAILED')) sync = 'failed';
  else if (dayEvents.some((e) => e.status === 'SAVED' || e.status === 'SENDING')) {
    sync = online && lastOutcome?.kind !== 'offline' ? 'waiting' : 'onDevice';
  }

  return {
    nowMs,
    timeZone,
    derived,
    totals,
    flags,
    phase,
    online,
    sync,
    snapshotAtMs: snapshot?.receivedAtMs ?? null,
    statusLoaded: Boolean(snapshot),
    statusToday: snapshot?.status.today.date === derived.today,
  };
}

type WeekDay = { date: string; kind: string; workedMinutes: number; creditedMinutes: number };

export interface HomeWeek {
  days: WeekStrandDay[];
  totalMinutes: number;
  targetMinutes: number;
}

/**
 * The week strand: `GET /me/timesheets/week` when available (shared with Hours), else the week from
 * the stored snapshot; today's value is live.
 */
export function useHomeWeek(
  model: AttendanceModel,
  labels: {
    today: string;
    leave: string;
    open: string;
    hours: (value: string) => string;
    day: (day: string, value: string) => string;
  },
): HomeWeek | null {
  const user = useCurrentUser();
  const today = model.derived.today;
  // Same cache entry as the Hours tab (keyed by the week's Monday).
  const query = useTimesheetWeek(weekStartOf(parseLocalDate(today)));
  const fromServer = query.data;
  const snapshotWeek = useOfflineStore((s) => s.snapshot?.status.week);
  const source: { days: WeekDay[]; targetMinutes: number } | null =
    fromServer && fromServer.days.some((d) => d.date === today)
      ? fromServer
      : snapshotWeek && snapshotWeek.days.some((d) => d.date === today)
        ? snapshotWeek
        : null;
  if (!user || !source) return null;

  const liveTodayMin = Math.floor(model.totals.workedTodaySec / 60);
  const running = model.phase === 'working' || model.phase === 'onBreak';
  const totalMinutes = source.days.reduce(
    (sum, day) =>
      sum +
      (day.date === today ? liveTodayMin + day.creditedMinutes : day.workedMinutes + day.creditedMinutes),
    0,
  );
  const days = source.days.map<WeekStrandDay>((day) => {
    const weekday = formatWeekdayShort(parseLocalDate(day.date));
    if (day.date === today) {
      const done = model.phase === 'dayCompleted';
      const value = running || done || liveTodayMin > 0 ? formatDuration(liveTodayMin) : labels.today;
      return {
        key: day.date,
        label: weekday,
        kind: done ? 'recorded' : 'today',
        value,
        accessibilityLabel: labels.day(
          weekday,
          running || done ? labels.hours(formatDuration(liveTodayMin)) : labels.today,
        ),
      };
    }
    switch (day.kind) {
      case 'RECORDED':
        return {
          key: day.date,
          label: weekday,
          kind: 'recorded',
          value: formatDuration(day.workedMinutes),
          accessibilityLabel: labels.day(weekday, labels.hours(formatDuration(day.workedMinutes))),
        };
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
        return day.workedMinutes > 0
          ? { key: day.date, label: weekday, kind: 'recorded', value: formatDuration(day.workedMinutes) }
          : { key: day.date, label: weekday, kind: 'off' };
      default:
        return { key: day.date, label: weekday, kind: 'future' };
    }
  });
  return { days, totalMinutes, targetMinutes: source.targetMinutes };
}
