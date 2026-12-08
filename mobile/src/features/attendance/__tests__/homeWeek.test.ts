import type { OutboxEvent } from '@/offline/outbox';
import type { AttendanceStatus, StoredSnapshot } from '@/offline/snapshot';
import { snapshotFixture, workingSnapshot } from '@/offline/__tests__/fixtures';

import { deriveAttendance, liveTotals } from '../derive';
import { homePhase, homeWeek, type HomeWeekLabels, type WeekDay } from '../homeWeek';

const ms = (iso: string) => Date.parse(iso);

const LABELS: HomeWeekLabels = {
  today: 'Today',
  leave: 'Leave',
  open: 'Open',
  hours: (value) => `${value} hours`,
  day: (day, value) => `${day}, ${value}`,
};

function stored(status: AttendanceStatus): StoredSnapshot {
  const serverTimeMs = ms(status.serverTime);
  return { status, serverTimeMs, receivedAtMs: serverTimeMs };
}

function stop(at: string): OutboxEvent {
  return {
    clientEventId: `stop-${at}`,
    userId: 'user-markus',
    type: 'WORK_STOP',
    occurredAt: at,
    occurredAtMs: ms(at),
    timeZone: 'Europe/Berlin',
    status: 'SAVED',
    attempts: 0,
    createdAtMs: ms(at),
  };
}

/** The strand as Home shows it: the given server week, the saved status and this phone's events, at `now`. */
function strand(
  days: WeekDay[],
  status: AttendanceStatus,
  now: string,
  { timeZone = 'Europe/Berlin', events = [] as OutboxEvent[] } = {},
) {
  const derived = deriveAttendance({ snapshot: stored(status), events, nowMs: ms(now), timeZone });
  const totals = liveTotals(derived, ms(now));
  const week = homeWeek(
    { days, targetMinutes: 2400 },
    { derived, totals, phase: homePhase(derived) },
    LABELS,
  );
  return {
    total: week.totalMinutes,
    cells: Object.fromEntries(week.days.map((d) => [d.key, `${d.kind} ${d.value ?? ''}`.trim()])),
  };
}

/** Monday 7 to Sunday 13 December 2026; `today` is TODAY and later days FUTURE (weekend OFF). */
function week(today: string, worked: Record<string, number> = {}): WeekDay[] {
  const dates = ['07', '08', '09', '10', '11', '12', '13'].map((d) => `2026-12-${d}`);
  return dates.map((date, i) => ({
    date,
    kind: date === today ? 'TODAY' : date < today ? 'RECORDED' : i >= 5 ? 'OFF' : 'FUTURE',
    workedMinutes: worked[date] ?? 0,
    creditedMinutes: 0,
  }));
}

/** Open since Monday 20:33 Berlin, with a break from 21:00 to 23:00. */
const NIGHT: AttendanceStatus['session'] = {
  id: 'night',
  startedAt: '2026-12-07T19:33:00Z',
  breaks: [{ startedAt: '2026-12-07T20:00:00Z', endedAt: '2026-12-07T22:00:00Z' }],
};

describe('Home week strand', () => {
  it('puts an open session from Monday evening on Monday only, viewed after midnight', () => {
    // Tuesday 00:51 Berlin; the server counted Monday's 2:18 when it answered.
    const status = workingSnapshot('2026-12-07T23:51:00Z', {
      session: NIGHT,
      today: { date: '2026-12-07', workedMinutes: 138, breakMinutes: 120, targetMinutes: 480 },
    });
    const days = week('2026-12-08', { '2026-12-07': 138 });

    const atAnswer = strand(days, status, '2026-12-07T23:51:00Z');
    expect(atAnswer.cells['2026-12-07']).toBe('recorded 2:18');
    expect(atAnswer.cells['2026-12-08']).toBe('today Today');
    expect(atAnswer.total).toBe(138);

    // Half an hour later the minutes still go to Monday; Tuesday stays empty.
    const later = strand(days, status, '2026-12-08T00:21:00Z');
    expect(later.cells['2026-12-07']).toBe('recorded 2:48');
    expect(later.cells['2026-12-08']).toBe('today Today');
    expect(later.total).toBe(168);
  });

  it('keeps a session stopped after midnight on Monday while the stop is only on this phone', () => {
    const status = workingSnapshot('2026-12-07T23:51:00Z', {
      session: NIGHT,
      today: { date: '2026-12-07', workedMinutes: 138, breakMinutes: 120, targetMinutes: 480 },
    });
    const result = strand(week('2026-12-08', { '2026-12-07': 138 }), status, '2026-12-08T00:10:00Z', {
      events: [stop('2026-12-08T00:00:00Z')],
    });
    expect(result.cells['2026-12-07']).toBe('recorded 2:27');
    expect(result.cells['2026-12-08']).toBe('today Today');
    expect(result.total).toBe(147);
  });

  it('shows a closed overnight session on Monday as the server counts it', () => {
    const status = snapshotFixture({
      serverTime: '2026-12-08T06:10:00Z',
      today: { date: '2026-12-08', workedMinutes: 0, breakMinutes: 0, targetMinutes: 480 },
    });
    const result = strand(week('2026-12-08', { '2026-12-07': 147 }), status, '2026-12-08T06:10:00Z');
    expect(result.cells['2026-12-07']).toBe('recorded 2:27');
    expect(result.cells['2026-12-08']).toBe('today Today');
    expect(result.total).toBe(147);
  });

  it('leaves out a session from Sunday evening when Monday starts a new week', () => {
    // Open since Sunday 6 December 22:00 Berlin, viewed Monday 00:30: Sunday is last week's.
    const status = workingSnapshot('2026-12-06T23:30:00Z', {
      session: { id: 'sunday', startedAt: '2026-12-06T21:00:00Z', breaks: [] },
      today: { date: '2026-12-06', workedMinutes: 150, breakMinutes: 0, targetMinutes: 0 },
    });
    const result = strand(week('2026-12-07'), status, '2026-12-06T23:30:00Z');
    expect(result.cells['2026-12-07']).toBe('today Today');
    expect(result.total).toBe(0);
  });

  it('decides today in the employee’s time zone', () => {
    // The same instants in New York: started Monday 14:33, now Monday 18:51, so it is today’s work there.
    const status = workingSnapshot('2026-12-07T23:51:00Z', {
      session: NIGHT,
      today: { date: '2026-12-07', workedMinutes: 138, breakMinutes: 120, targetMinutes: 480 },
    });
    const result = strand(week('2026-12-07', { '2026-12-07': 138 }), status, '2026-12-07T23:51:00Z', {
      timeZone: 'America/New_York',
    });
    expect(result.cells['2026-12-07']).toBe('today 2:18');
    expect(result.cells['2026-12-08']).toBe('future');
    expect(result.total).toBe(138);
  });

  it('during the day, today’s value is live and replaces what the server counted earlier', () => {
    const status = workingSnapshot('2026-12-08T08:00:00Z', {
      session: { id: 'day', startedAt: '2026-12-08T06:00:00Z', breaks: [] },
      today: { date: '2026-12-08', workedMinutes: 120, breakMinutes: 0, targetMinutes: 480 },
    });
    const result = strand(
      week('2026-12-08', { '2026-12-07': 480, '2026-12-08': 120 }),
      status,
      '2026-12-08T09:00:00Z',
    );
    expect(result.cells['2026-12-07']).toBe('recorded 8:00');
    expect(result.cells['2026-12-08']).toBe('today 3:00');
    expect(result.total).toBe(480 + 180);
  });
});
