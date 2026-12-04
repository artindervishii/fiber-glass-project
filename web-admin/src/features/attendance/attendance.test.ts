import type { AttendanceEvent, MapEntry, MemberStatus } from './api';
import { matchesFilter, sessionDayOf, sessionRows, todayRows } from './rows';
import { instantAt, localDateOf, localTimeOf } from './time';

const BERLIN = 'Europe/Berlin';
const arben = { id: 'e-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' };
const lena = { id: 'e-2', displayName: 'Lena Schulz', employeeNumber: 'FG-2043' };

describe('times in the employee’s time zone', () => {
  it('puts an instant on the local calendar day, also just after midnight', () => {
    expect(localDateOf('2026-11-27T22:59:00Z', BERLIN)).toBe('2026-11-27');
    expect(localDateOf('2026-11-27T23:00:00Z', BERLIN)).toBe('2026-11-28');
    expect(localTimeOf('2026-11-27T06:12:00Z', BERLIN)).toBe('07:12');
  });

  it('turns a wall-clock time back into the instant, across clock changes', () => {
    expect(instantAt('2026-11-27', '17:50', BERLIN)).toBe('2026-11-27T16:50:00.000Z');
    // Summer time: two hours ahead of UTC.
    expect(instantAt('2026-07-01', '08:00', BERLIN)).toBe('2026-07-01T06:00:00.000Z');
    // The days the clocks change: before and after the switch.
    expect(instantAt('2026-03-29', '01:30', BERLIN)).toBe('2026-03-29T00:30:00.000Z');
    expect(instantAt('2026-03-29', '04:00', BERLIN)).toBe('2026-03-29T02:00:00.000Z');
    expect(instantAt('2026-10-25', '12:00', BERLIN)).toBe('2026-10-25T11:00:00.000Z');
  });

  it('moves a stop after midnight to the next calendar day', () => {
    expect(instantAt('2026-11-27', '01:15', BERLIN, true)).toBe('2026-11-28T00:15:00.000Z');
  });
});

type Event = Pick<AttendanceEvent, 'type' | 'status' | 'occurredAt' | 'timeZone'>;
const event = (type: Event['type'], occurredAt: string, status: Event['status'] = 'ACCEPTED'): Event => ({
  type,
  status,
  occurredAt,
  timeZone: BERLIN,
});

describe('the day an event opens in the session drawer', () => {
  it('is the clock-in’s own day for a clock-in', () => {
    expect(sessionDayOf(event('WORK_START', '2026-11-26T23:30:00Z'), [])).toBe('2026-11-27');
  });

  it('is the day the session started for a stop after midnight', () => {
    const start = event('WORK_START', '2026-11-27T20:00:00Z');
    const stop = event('WORK_STOP', '2026-11-27T23:40:00Z');
    expect(sessionDayOf(stop, [stop, start])).toBe('2026-11-27');
  });

  it('follows a system stop back to the start day, days later', () => {
    // Started on Friday, never ended, stopped by the system at midnight on Sunday.
    const start = event('WORK_START', '2026-11-27T06:05:00Z');
    const systemStop = event('WORK_STOP', '2026-11-28T23:00:00Z');
    const earlier = event('WORK_START', '2026-11-26T06:00:00Z');
    expect(sessionDayOf(systemStop, [systemStop, start, earlier])).toBe('2026-11-27');
  });

  it('skips clock-ins that were rejected or voided', () => {
    const accepted = event('WORK_START', '2026-11-26T06:00:00Z');
    const rejected = event('WORK_START', '2026-11-27T06:00:00Z', 'REJECTED');
    const stop = event('WORK_STOP', '2026-11-27T15:00:00Z');
    expect(sessionDayOf(stop, [stop, rejected, accepted])).toBe('2026-11-26');
  });

  it('is unknown when the clock-in is not among the events', () => {
    expect(sessionDayOf(event('BREAK_START', '2026-11-27T10:00:00Z'), [])).toBeUndefined();
  });
});

function point(at: string): MapEntry['start'] {
  return { at, eventStatus: 'ACCEPTED', locationStatus: 'CAPTURED', syncedLate: false };
}

function entry(overrides: Partial<MapEntry>): MapEntry {
  return {
    sessionId: 's-1',
    employee: arben,
    needsReview: false,
    start: point('2026-12-04T06:00:00Z'),
    state: 'ENDED',
    workDate: '2026-12-04',
    workedMinutes: 480,
    ...overrides,
  };
}

function status(overrides: Partial<MemberStatus>): MemberStatus {
  return {
    employee: arben,
    flags: [],
    openIssues: [],
    state: 'NOT_WORKING',
    todayBreakMinutes: 0,
    todayWorkedMinutes: 0,
    ...overrides,
  };
}

describe('today’s attendance rows', () => {
  it('takes the live state from the backend and the times from the sessions', () => {
    const [row] = todayRows(
      [status({ state: 'WORKING', sessionStartedAt: '2026-12-04T06:12:00Z', todayWorkedMinutes: 95 })],
      [entry({ state: 'WORKING', start: point('2026-12-04T06:12:00Z') })],
      '2026-12-04',
    );
    expect(row).toMatchObject({ state: 'WORKING', clockIn: '2026-12-04T06:12:00Z', workedMinutes: 95 });
    expect(row?.clockOut).toBeUndefined();
  });

  it('shows the last stop of a finished day and flags a session to review', () => {
    const [row] = todayRows(
      [status({ todayWorkedMinutes: 470 })],
      [
        entry({
          sessionId: 's-2',
          start: point('2026-12-04T11:00:00Z'),
          stop: point('2026-12-04T15:00:00Z'),
        }),
        entry({ needsReview: true, stop: point('2026-12-04T10:00:00Z') }),
      ],
      '2026-12-04',
    );
    expect(row).toMatchObject({
      state: 'FINISHED',
      clockIn: '2026-12-04T06:00:00Z',
      clockOut: '2026-12-04T15:00:00Z',
      needsReview: true,
    });
  });

  it('marks a missing clock-out from an earlier day for the "missing" filter', () => {
    const rows = todayRows(
      [
        status({
          openIssues: [
            {
              type: 'MISSING_CLOCK_OUT',
              date: '2026-12-03',
              sessionId: 's-9',
              startedAt: '2026-12-03T06:00:00Z',
            },
          ],
        }),
        status({ employee: lena }),
      ],
      [],
      '2026-12-04',
    );
    expect(rows.map((row) => row.state)).toEqual(['NOT_WORKING', 'NOT_WORKING']);
    expect(rows.filter((row) => matchesFilter(row, 'missing')).map((row) => row.employee.id)).toEqual([
      'e-1',
    ]);
  });
});

describe('an earlier day’s rows', () => {
  it('lists one row per session, by name and start, with the backend’s state', () => {
    const rows = sessionRows([
      entry({ sessionId: 'b', employee: lena, state: 'MISSING_CLOCK_OUT' }),
      entry({ sessionId: 'a2', start: point('2026-12-04T12:00:00Z') }),
      entry({ sessionId: 'a1' }),
    ]);
    expect(rows.map((row) => [row.id, row.state])).toEqual([
      ['a1', 'FINISHED'],
      ['a2', 'FINISHED'],
      ['b', 'MISSING_CLOCK_OUT'],
    ]);
  });
});
