import type { OutboxEvent, OutboxStatus } from '@/offline/outbox';
import type { StoredSnapshot } from '@/offline/snapshot';
import { RULES, snapshotFixture, workingSnapshot } from '@/offline/__tests__/fixtures';

import { daySummary, deriveAttendance, liveTotals, type DeriveInput } from '../derive';
import { activeReminders, computeFlags, type Reminder } from '../flags';

const TZ = 'Europe/Berlin';
const ms = (iso: string) => Date.parse(iso);

function stored(status: StoredSnapshot['status'], receivedAt?: string): StoredSnapshot {
  const serverTimeMs = ms(status.serverTime);
  return { status, serverTimeMs, receivedAtMs: receivedAt ? ms(receivedAt) : serverTimeMs };
}

let seq = 0;
function event(
  type: OutboxEvent['type'],
  at: string,
  extra: Partial<OutboxEvent> = {},
  status: OutboxStatus = 'SAVED',
): OutboxEvent {
  seq += 1;
  return {
    clientEventId: `evt-${seq}`,
    userId: 'user-arben',
    type,
    occurredAt: new Date(ms(at)).toISOString(),
    occurredAtMs: ms(at),
    timeZone: TZ,
    status,
    attempts: 0,
    createdAtMs: ms(at),
    ...extra,
  };
}

function derive(input: Partial<DeriveInput> & { now: string }) {
  const derived = deriveAttendance({
    snapshot: input.snapshot ?? null,
    events: input.events ?? [],
    nowMs: ms(input.now),
    timeZone: TZ,
  });
  return { derived, totals: liveTotals(derived, ms(input.now)) };
}

describe('state from snapshot plus pending events', () => {
  it('shows the server session and derives the timer from timestamps', () => {
    const { derived, totals } = derive({
      snapshot: stored(
        workingSnapshot('2026-11-27T10:00:00Z', {
          today: { date: '2026-11-27', workedMinutes: 198, breakMinutes: 30, targetMinutes: 480 },
        }),
      ),
      now: '2026-11-27T10:44:18Z',
    });
    expect(derived.state).toBe('WORKING');
    // 06:12 → 10:44:18 minus the 30-minute break = 4:02:18
    expect(totals.sessionWorkedSec).toBe(4 * 3600 + 2 * 60 + 18);
    expect(totals.workedTodaySec).toBe(4 * 3600 + 2 * 60 + 18);
    expect(totals.breakTodaySec).toBe(30 * 60);
  });

  it('shows elapsed time on the server clock when the phone clock is off', () => {
    // Phone is 10 minutes behind: the snapshot arrived at phone time 09:50 while the server said 10:00.
    const { totals } = derive({
      snapshot: stored(
        workingSnapshot('2026-11-27T10:00:00Z', {
          today: { date: '2026-11-27', workedMinutes: 198, breakMinutes: 30, targetMinutes: 480 },
        }),
        '2026-11-27T09:50:00Z',
      ),
      now: '2026-11-27T10:34:18Z', // phone time; server time is 10:44:18
    });
    expect(totals.sessionWorkedSec).toBe(4 * 3600 + 2 * 60 + 18);
  });

  it('applies offline start, break and resume on top of a not-working snapshot', () => {
    const { derived, totals } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:12:00Z', {
          jobSiteId: 'site-3',
          jobSiteName: 'Lot 3',
          location: { status: 'CAPTURED' },
        }),
        event('BREAK_START', '2026-11-27T09:00:00Z'),
        event('BREAK_END', '2026-11-27T09:30:00Z'),
      ],
      now: '2026-11-27T10:44:18Z',
    });
    expect(derived.state).toBe('WORKING');
    expect(derived.session).toMatchObject({
      startPending: true,
      jobSite: { id: 'site-3', name: 'Lot 3' },
      startLocationStatus: 'CAPTURED',
    });
    expect(derived.unsentCount).toBe(3);
    expect(totals.workedTodaySec).toBe(4 * 3600 + 2 * 60 + 18);
  });

  it('is on break with the running break counted from its start', () => {
    const { derived, totals } = derive({
      snapshot: stored(
        workingSnapshot('2026-11-27T10:40:00Z', {
          today: { date: '2026-11-27', workedMinutes: 238, breakMinutes: 30, targetMinutes: 480 },
        }),
      ),
      events: [event('BREAK_START', '2026-11-27T10:44:00Z')],
      now: '2026-11-27T10:56:45Z',
    });
    expect(derived.state).toBe('ON_BREAK');
    expect(totals.currentBreakSec).toBe(12 * 60 + 45);
    expect(totals.workedTodaySec).toBe(4 * 3600 + 2 * 60); // paused at 10:44
  });

  it('discards breaks under the minimum and counts them as work', () => {
    const { derived, totals } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:00:00Z'),
        event('BREAK_START', '2026-11-27T07:00:00Z'),
        event('BREAK_END', '2026-11-27T07:00:40Z'),
      ],
      now: '2026-11-27T08:00:00Z',
    });
    expect(derived.session?.breaks).toEqual([]);
    expect(totals.workedTodaySec).toBe(2 * 3600);
    expect(RULES.minBreakSeconds).toBe(60);
  });

  it('finishes the day on an offline stop and keeps the totals', () => {
    const { derived, totals } = derive({
      snapshot: stored(
        workingSnapshot('2026-11-27T12:00:00Z', {
          today: { date: '2026-11-27', workedMinutes: 318, breakMinutes: 30, targetMinutes: 480 },
        }),
      ),
      events: [event('WORK_STOP', '2026-11-27T15:24:00Z', { location: { status: 'UNAVAILABLE' } })],
      now: '2026-11-27T15:30:00Z',
    });
    expect(derived.state).toBe('NOT_WORKING');
    expect(derived.lastCompleted).toMatchObject({
      stopPending: true,
      stopLocationStatus: 'UNAVAILABLE',
      breakSec: 1800,
    });
    expect(derived.lastCompleted?.workedSec).toBe((8 * 60 + 42) * 60);
    expect(totals.workedTodaySec).toBe((8 * 60 + 42) * 60);
  });

  it('skips invalid transitions as the server would', () => {
    const { derived } = derive({
      snapshot: stored(snapshotFixture()),
      events: [event('BREAK_START', '2026-11-27T07:00:00Z'), event('WORK_STOP', '2026-11-27T07:10:00Z')],
      now: '2026-11-27T08:00:00Z',
    });
    expect(derived.state).toBe('NOT_WORKING');
    expect(derived.lastCompleted).toBeUndefined();
  });

  it('removes a start undone within 3 seconds, whether or not it was sent', () => {
    const start = event('WORK_START', '2026-11-27T06:12:00Z');
    const local = derive({
      snapshot: stored(snapshotFixture()),
      events: [start, event('VOID', '2026-11-27T06:12:02Z', { voidsClientEventId: start.clientEventId })],
      now: '2026-11-27T06:12:05Z',
    });
    expect(local.derived.state).toBe('NOT_WORKING');

    const sent = { ...start, status: 'SYNCED' as const };
    const remote = derive({
      snapshot: stored(
        workingSnapshot('2026-11-27T06:12:01Z', {
          session: { id: 's', startedAt: '2026-11-27T06:12:00Z', breaks: [] },
        }),
      ),
      events: [sent, event('VOID', '2026-11-27T06:12:02Z', { voidsClientEventId: start.clientEventId })],
      now: '2026-11-27T06:12:05Z',
    });
    expect(remote.derived.state).toBe('NOT_WORKING');
  });

  it('ignores acknowledged events (the snapshot already has them)', () => {
    const { derived } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:12:00Z', {}, 'SYNCED'),
        event('BREAK_START', '2026-11-27T07:00:00Z', {}, 'REJECTED'),
      ],
      now: '2026-11-27T08:00:00Z',
    });
    expect(derived.state).toBe('NOT_WORKING');
    expect(derived.unsentCount).toBe(0);
  });

  it('starts from a blank state before the first snapshot (first launch offline)', () => {
    const { derived, totals } = derive({
      events: [event('WORK_START', '2026-11-27T06:12:00Z')],
      now: '2026-11-27T07:12:00Z',
    });
    expect(derived.state).toBe('WORKING');
    expect(derived.rules).toBeUndefined();
    expect(totals.workedTodaySec).toBe(3600);
    expect(computeFlags(derived, totals).flags.size).toBe(0);
  });

  it('after midnight, adds the open session to its start day’s earlier work, as the server reports it', () => {
    // An earlier 2-hour session on the 27th, then a session from 22:00 Berlin still open at 00:30.
    const status = workingSnapshot('2026-11-27T23:30:00Z', {
      session: { id: 'night', startedAt: '2026-11-27T21:00:00Z', breaks: [] },
      today: {
        date: '2026-11-27',
        workedMinutes: 120 + 150,
        breakMinutes: 0,
        targetMinutes: 480,
        firstStartAt: '2026-11-27T13:00:00Z',
      },
    });
    const { derived, totals } = derive({ snapshot: stored(status), now: '2026-11-27T23:30:00Z' });
    expect(derived.today).toBe('2026-11-28');
    expect(derived.totalsDay).toBe('2026-11-27');
    expect(totals.sessionWorkedSec).toBe(150 * 60);
    expect(totals.workedTodaySec).toBe(270 * 60);
  });

  it('keeps a short earlier session the server rounded to a whole minute', () => {
    // 00:12–00:14 (1:29 worked, 1 minute on the server), then a session running for 15 s.
    const status = workingSnapshot('2026-11-30T23:17:44Z', {
      session: { id: 'second', startedAt: '2026-11-30T23:17:29Z', breaks: [] },
      today: {
        date: '2026-12-01',
        workedMinutes: 1,
        breakMinutes: 0,
        targetMinutes: 480,
        firstStartAt: '2026-11-30T23:12:40Z',
      },
    });
    const { totals } = derive({ snapshot: stored(status), now: '2026-11-30T23:17:44Z' });
    expect(totals.sessionWorkedSec).toBe(15);
    expect(totals.workedTodaySec).toBe(60 + 15);
  });

  it('does not invent an earlier session from the server’s rounding', () => {
    // Only the running session today: 5:30 exact, 5 minutes on the server.
    const status = workingSnapshot('2026-11-27T10:05:30Z', {
      session: { id: 'only', startedAt: '2026-11-27T10:00:00Z', breaks: [] },
      today: {
        date: '2026-11-27',
        workedMinutes: 5,
        breakMinutes: 0,
        targetMinutes: 480,
        firstStartAt: '2026-11-27T10:00:00Z',
      },
    });
    const { totals } = derive({ snapshot: stored(status), now: '2026-11-27T10:05:30Z' });
    expect(totals.workedTodaySec).toBe(330);
  });

  it('counts a session that crosses midnight toward the day it started', () => {
    const { derived, totals } = derive({
      snapshot: stored(
        snapshotFixture({
          serverTime: '2026-11-27T20:00:00Z',
          today: { date: '2026-11-27', workedMinutes: 0, breakMinutes: 0, targetMinutes: 480 },
        }),
      ),
      events: [event('WORK_START', '2026-11-27T21:00:00Z')], // 22:00 Berlin
      now: '2026-11-27T23:30:00Z', // 00:30 next day
    });
    expect(derived.today).toBe('2026-11-28');
    expect(derived.session?.date).toBe('2026-11-27');
    expect(totals.sessionWorkedSec).toBe(2.5 * 3600);
  });

  it('after midnight, a start that is only on this phone keeps its start day’s totals', () => {
    // Two hours earlier on the 27th (on the server), then an offline start at 22:00 Berlin, still open at 00:30.
    const { derived, totals } = derive({
      snapshot: stored(
        snapshotFixture({
          serverTime: '2026-11-27T20:00:00Z',
          today: {
            date: '2026-11-27',
            workedMinutes: 120,
            breakMinutes: 0,
            targetMinutes: 480,
            firstStartAt: '2026-11-27T13:00:00Z',
          },
        }),
      ),
      events: [event('WORK_START', '2026-11-27T21:00:00Z')],
      now: '2026-11-27T23:30:00Z',
    });
    expect(derived.today).toBe('2026-11-28');
    expect(derived.totalsDay).toBe('2026-11-27');
    expect(derived.targetMinutes).toBe(480);
    expect(totals.workedTodaySec).toBe((120 + 150) * 60);
  });

  it('a session stopped after midnight on this phone stays on its start day until the server has it', () => {
    // Open on the server since 22:00 Berlin on the 27th; stopped offline at 01:00 Berlin on the 28th.
    const status = workingSnapshot('2026-11-27T23:00:00Z', {
      session: { id: 'night', startedAt: '2026-11-27T21:00:00Z', breaks: [] },
      today: { date: '2026-11-27', workedMinutes: 120, breakMinutes: 0, targetMinutes: 480 },
    });
    const { derived, totals } = derive({
      snapshot: stored(status),
      events: [event('WORK_STOP', '2026-11-28T00:00:00Z')],
      now: '2026-11-28T00:10:00Z',
    });
    expect(derived.state).toBe('NOT_WORKING');
    expect(derived.today).toBe('2026-11-28');
    expect(derived.totalsDay).toBe('2026-11-27');
    expect(derived.lastCompleted?.workedSec).toBe(3 * 3600);
    expect(totals.workedTodaySec).toBe(3 * 3600);
  });

  it('an offline session from 22:00 to 01:00 counts toward the evening it started', () => {
    const { derived, totals } = derive({
      snapshot: stored(
        snapshotFixture({
          serverTime: '2026-11-27T20:00:00Z',
          today: { date: '2026-11-27', workedMinutes: 120, breakMinutes: 0, targetMinutes: 480 },
        }),
      ),
      events: [event('WORK_START', '2026-11-27T21:00:00Z'), event('WORK_STOP', '2026-11-28T00:00:00Z')],
      now: '2026-11-28T00:10:00Z',
    });
    expect(derived.totalsDay).toBe('2026-11-27');
    expect(derived.lastCompleted?.workedSec).toBe(3 * 3600);
    expect(totals.workedTodaySec).toBe((120 + 180) * 60);
  });

  it('a session stopped before midnight is yesterday’s: the next morning starts empty', () => {
    const status = workingSnapshot('2026-11-27T20:00:00Z', {
      session: { id: 'evening', startedAt: '2026-11-27T19:00:00Z', breaks: [] },
      today: { date: '2026-11-27', workedMinutes: 60, breakMinutes: 0, targetMinutes: 480 },
    });
    const { derived, totals } = derive({
      snapshot: stored(status),
      events: [event('WORK_STOP', '2026-11-27T22:00:00Z')], // 23:00 Berlin
      now: '2026-11-28T06:00:00Z',
    });
    expect(derived.totalsDay).toBe('2026-11-28');
    expect(derived.lastCompleted).toBeUndefined();
    expect(totals.workedTodaySec).toBe(0);
  });

  it('decides the day in the employee’s time zone', () => {
    // 22:00–00:30 in Berlin is 16:00–18:30 in New York: one day there.
    const status = workingSnapshot('2026-11-27T23:30:00Z', {
      session: { id: 'night', startedAt: '2026-11-27T21:00:00Z', breaks: [] },
      today: { date: '2026-11-27', workedMinutes: 150, breakMinutes: 0, targetMinutes: 480 },
    });
    const inBerlin = deriveAttendance({
      snapshot: stored(status),
      events: [],
      nowMs: ms('2026-11-27T23:30:00Z'),
      timeZone: 'Europe/Berlin',
    });
    const inNewYork = deriveAttendance({
      snapshot: stored(status),
      events: [],
      nowMs: ms('2026-11-27T23:30:00Z'),
      timeZone: 'America/New_York',
    });
    expect([inBerlin.today, inBerlin.totalsDay]).toEqual(['2026-11-28', '2026-11-27']);
    expect([inNewYork.today, inNewYork.totalsDay]).toEqual(['2026-11-27', '2026-11-27']);
  });
});

describe('offline flags', () => {
  const working = (workedMinutes: number, breakMinutes: number, events: OutboxEvent[] = []) => {
    // Session started at 06:00Z; the server says `workedMinutes` at 06:00Z + worked + break.
    const startMs = ms('2026-11-27T05:00:00Z');
    const serverTimeMs = startMs + (workedMinutes + breakMinutes) * 60_000;
    const breaks = breakMinutes
      ? [
          {
            startedAt: '2026-11-27T08:00:00Z',
            endedAt: new Date(ms('2026-11-27T08:00:00Z') + breakMinutes * 60_000).toISOString(),
          },
        ]
      : [];
    const status = workingSnapshot(new Date(serverTimeMs).toISOString(), {
      session: { id: 's', startedAt: '2026-11-27T05:00:00Z', breaks },
      today: { date: '2026-11-27', workedMinutes, breakMinutes, targetMinutes: 480 },
      // What the server reports at that moment (it has not seen any confirmation yet).
      flags: workedMinutes >= RULES.dailyLimitMinutes ? ['LIMIT_CHECK'] : [],
    });
    return derive({ snapshot: stored(status), events, now: new Date(serverTimeMs).toISOString() });
  };

  it('asks for the break after the break threshold without enough break', () => {
    const { derived, totals } = working(360, 0);
    const state = computeFlags(derived, totals);
    expect([...state.flags]).toEqual(['BREAK_DUE']);
    expect(state.breakRequiredMinutes).toBe(RULES.requiredBreakMinutes);
  });

  it('does not ask once the required break was taken', () => {
    const { derived, totals } = working(400, 30);
    expect(computeFlags(derived, totals).flags.has('BREAK_DUE')).toBe(false);
  });

  it('asks for the longer break at the extended tier', () => {
    const { derived, totals } = working(545, 30);
    const state = computeFlags(derived, totals);
    expect(state.flags.has('BREAK_DUE')).toBe(true);
    expect(state.breakRequiredMinutes).toBe(RULES.extendedRequiredBreakMinutes);
  });

  it('shows overtime past the employee’s target, with the amount', () => {
    const { derived, totals } = working(572, 45);
    const state = computeFlags(derived, totals);
    expect(state.flags.has('OVERTIME')).toBe(true);
    expect(state.overtimeSec).toBe(92 * 60);
    expect(state.flags.has('NEAR_LIMIT')).toBe(true);
    expect(state.secondsToLimit).toBe(28 * 60);
  });

  it('shows overtime only from its first full minute, also on a day without a target', () => {
    const at = (now: string) => {
      const status = workingSnapshot('2026-11-28T07:00:00Z', {
        policy: { ...RULES, overtimeAfterMinutes: 0 },
        session: { id: 's', startedAt: '2026-11-28T07:00:00Z', breaks: [] },
        today: { date: '2026-11-28', workedMinutes: 0, breakMinutes: 0, targetMinutes: 0 },
      });
      const { derived, totals } = derive({ snapshot: stored(status), now });
      return computeFlags(derived, totals);
    };
    const justStarted = at('2026-11-28T07:00:59Z');
    expect(justStarted.overtimeSec).toBe(59);
    expect(justStarted.flags.has('OVERTIME')).toBe(false);
    expect(at('2026-11-28T07:01:00Z').flags.has('OVERTIME')).toBe(true);
  });

  it('uses the target from the rules, not a fixed 8 hours', () => {
    const status = workingSnapshot('2026-11-27T11:00:00Z', {
      policy: { ...RULES, overtimeAfterMinutes: 300 },
      session: { id: 's', startedAt: '2026-11-27T05:00:00Z', breaks: [] },
      today: { date: '2026-11-27', workedMinutes: 360, breakMinutes: 0, targetMinutes: 300 },
    });
    const { derived, totals } = derive({ snapshot: stored(status), now: '2026-11-27T11:00:00Z' });
    expect(computeFlags(derived, totals).overtimeSec).toBe(60 * 60);
  });

  it('raises the limit check at the daily limit until it is confirmed', () => {
    const before = working(600, 45);
    expect(computeFlags(before.derived, before.totals).flags.has('LIMIT_CHECK')).toBe(true);
    const confirmed = working(600, 45, [event('LIMIT_CONFIRMED', '2026-11-27T15:45:00Z')]);
    expect(confirmed.derived.session?.limitConfirmed).toBe(true);
    expect(computeFlags(confirmed.derived, confirmed.totals).flags.has('LIMIT_CHECK')).toBe(false);
  });

  it('waits for the server’s own minutes before treating a missing limit check as answered', () => {
    // The server rounds each session down: 600.5 exact minutes can still be 599 there, unflagged.
    const snapshot = (workedMinutes: number) =>
      workingSnapshot('2026-11-27T15:00:30Z', {
        session: { id: 's', startedAt: '2026-11-27T05:00:00Z', breaks: [] },
        today: { date: '2026-11-27', workedMinutes, breakMinutes: 0, targetMinutes: 480 },
        flags: [],
      });
    const early = derive({ snapshot: stored(snapshot(599)), now: '2026-11-27T15:00:30Z' });
    expect(early.derived.session?.limitConfirmed).toBe(false);
    expect(computeFlags(early.derived, early.totals).flags.has('LIMIT_CHECK')).toBe(true);

    const answered = derive({ snapshot: stored(snapshot(600)), now: '2026-11-27T15:00:30Z' });
    expect(answered.derived.session?.limitConfirmed).toBe(true);
  });

  it('counts the gap between two sessions as rest, as the server does', () => {
    const { derived, totals } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:00:00Z'),
        event('WORK_STOP', '2026-11-27T10:00:00Z'),
        event('WORK_START', '2026-11-27T10:30:00Z'),
      ],
      now: '2026-11-27T12:30:00Z',
    });
    expect(totals.workedTodaySec).toBe(360 * 60);
    expect(totals.breakTodaySec).toBe(0);
    expect(totals.restTodaySec).toBe(30 * 60);
    expect(computeFlags(derived, totals).flags.has('BREAK_DUE')).toBe(false);
    expect(activeReminders(derived, totals, ms('2026-11-27T12:30:00Z')).map((r) => r.kind)).not.toContain(
      'breakDue',
    );
  });

  it('takes the day’s first start from the snapshot for the rest between sessions', () => {
    const status = workingSnapshot('2026-11-27T11:00:00Z', {
      session: { id: 's', startedAt: '2026-11-27T09:00:00Z', breaks: [] },
      today: {
        date: '2026-11-27',
        workedMinutes: 360,
        breakMinutes: 0,
        targetMinutes: 480,
        firstStartAt: '2026-11-27T02:30:00Z',
      },
    });
    const { derived, totals } = derive({ snapshot: stored(status), now: '2026-11-27T11:00:00Z' });
    // 02:30 to 11:00 is 510 minutes, 360 of them worked.
    expect(totals.restTodaySec).toBe(150 * 60);
    expect(computeFlags(derived, totals).flags.has('BREAK_DUE')).toBe(false);
  });

  it('shows no flags while not working', () => {
    const { derived, totals } = derive({ snapshot: stored(snapshotFixture()), now: '2026-11-27T10:00:00Z' });
    expect(computeFlags(derived, totals).flags.size).toBe(0);
  });
});

describe('reminders', () => {
  const summary = (reminders: Reminder[]) =>
    reminders.map((r) => [r.kind, new Date(r.atDeviceMs).toISOString(), r.minutes]);
  const at = (now: string, events: OutboxEvent[]) => {
    const { derived, totals } = derive({ snapshot: stored(snapshotFixture()), events, now });
    return activeReminders(derived, totals, ms(now));
  };

  it('schedules both break tiers, near-limit and limit reminders from the rules while working', () => {
    expect(summary(at('2026-11-27T07:00:00Z', [event('WORK_START', '2026-11-27T06:00:00Z')]))).toEqual([
      ['breakDue', '2026-11-27T12:00:00.000Z', 30],
      ['longBreakDue', '2026-11-27T15:00:00.000Z', 45],
      ['nearLimit', '2026-11-27T15:30:00.000Z', 30],
      ['limitCheck', '2026-11-27T16:00:00.000Z', 600],
    ]);
  });

  it('keeps a reminder whose time has passed while its reason still holds', () => {
    // Android may deliver the 6-hour reminder late; dropping it here would cancel it.
    const reminders = at('2026-11-27T12:05:00Z', [event('WORK_START', '2026-11-27T06:00:00Z')]);
    expect(summary(reminders)[0]).toEqual(['breakDue', '2026-11-27T12:00:00.000Z', 30]);
  });

  it('drops a break reminder once that break was taken', () => {
    const reminders = at('2026-11-27T10:00:00Z', [
      event('WORK_START', '2026-11-27T06:00:00Z'),
      event('BREAK_START', '2026-11-27T09:00:00Z'),
      event('BREAK_END', '2026-11-27T09:30:00Z'),
    ]);
    expect(summary(reminders).map(([kind, when]) => [kind, when])).toEqual([
      ['longBreakDue', '2026-11-27T15:30:00.000Z'],
      ['nearLimit', '2026-11-27T16:00:00.000Z'],
      ['limitCheck', '2026-11-27T16:30:00.000Z'],
    ]);
  });

  it('drops the near-limit reminder at the limit and the limit check once confirmed', () => {
    const start = event('WORK_START', '2026-11-27T06:00:00Z');
    expect(at('2026-11-27T16:05:00Z', [start]).map((r) => r.kind)).toEqual([
      'breakDue',
      'longBreakDue',
      'limitCheck',
    ]);
    const confirmed = event('LIMIT_CONFIRMED', '2026-11-27T16:02:00Z');
    expect(at('2026-11-27T16:05:00Z', [start, confirmed]).map((r) => r.kind)).toEqual([
      'breakDue',
      'longBreakDue',
    ]);
  });

  it('schedules nothing on a break (the clock is paused)', () => {
    const events = [
      event('WORK_START', '2026-11-27T06:00:00Z'),
      event('BREAK_START', '2026-11-27T07:00:00Z'),
    ];
    expect(at('2026-11-27T07:10:00Z', events)).toEqual([]);
  });
});

describe('day summary next to the day total', () => {
  it('adds up for a second session: first start, gaps as break, total worked', () => {
    const { derived, totals } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:00:00Z'),
        event('BREAK_START', '2026-11-27T08:00:00Z'),
        event('BREAK_END', '2026-11-27T08:15:00Z'),
        event('WORK_STOP', '2026-11-27T10:00:00Z'),
        event('WORK_START', '2026-11-27T10:45:00Z'),
      ],
      now: '2026-11-27T12:00:00Z',
    });
    const day = daySummary(derived, totals);
    expect(day).toEqual({ startMs: ms('2026-11-27T06:00:00Z'), breakSec: 60 * 60 });
    // 6 h since the first start, 1 h of it breaks and the gap: 5 h worked.
    expect(totals.workedTodaySec).toBe(5 * 3600);
  });

  it('ends at the last stop once the day is finished', () => {
    const { derived, totals } = derive({
      snapshot: stored(snapshotFixture()),
      events: [
        event('WORK_START', '2026-11-27T06:00:00Z'),
        event('WORK_STOP', '2026-11-27T10:00:00Z'),
        event('WORK_START', '2026-11-27T10:30:00Z'),
        event('WORK_STOP', '2026-11-27T14:30:00Z'),
      ],
      now: '2026-11-27T18:00:00Z',
    });
    // The evening after the stop is not a break.
    expect(daySummary(derived, totals)).toEqual({
      startMs: ms('2026-11-27T06:00:00Z'),
      endMs: ms('2026-11-27T14:30:00Z'),
      breakSec: 30 * 60,
    });
  });

  it('is empty before anything started today', () => {
    const { derived, totals } = derive({ snapshot: stored(snapshotFixture()), now: '2026-11-27T05:00:00Z' });
    expect(daySummary(derived, totals)).toBeNull();
  });
});
