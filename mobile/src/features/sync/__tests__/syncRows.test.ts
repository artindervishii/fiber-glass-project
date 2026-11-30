import type { OutboxEvent, OutboxStatus } from '@/offline/outbox';

import { buildSyncSections } from '../syncRows';

const TZ = 'Europe/Berlin';
let seq = 0;

function event(
  type: OutboxEvent['type'],
  iso: string,
  status: OutboxStatus,
  extra: Partial<OutboxEvent> = {},
): OutboxEvent {
  seq += 1;
  const ms = Date.parse(iso);
  return {
    clientEventId: `e${seq}`,
    userId: 'u',
    type,
    occurredAt: iso,
    occurredAtMs: ms,
    timeZone: TZ,
    status,
    attempts: 0,
    createdAtMs: ms,
    ...extra,
  };
}

describe('sync screen rows', () => {
  it('lists unsent entries with a break and its end merged, as drawn', () => {
    const sections = buildSyncSections(
      [
        event('WORK_START', '2026-11-27T06:12:00Z', 'SAVED', { jobSiteName: 'Leipzig-Gohlis · Lot 3' }),
        event('BREAK_START', '2026-11-27T08:30:00Z', 'SAVED'),
        event('BREAK_END', '2026-11-27T08:45:00Z', 'FAILED'),
        event('BREAK_START', '2026-11-27T10:44:00Z', 'SAVED'),
      ],
      '2026-11-27',
      TZ,
    );
    expect(sections.unsent.map((r) => [r.kind, r.type, r.status])).toEqual([
      ['event', 'WORK_START', 'waiting'],
      ['break', 'BREAK_START', 'failed'],
      ['event', 'BREAK_START', 'waiting'],
    ]);
    expect(sections.unsent[0]?.jobSiteName).toBe('Leipzig-Gohlis · Lot 3');
    expect(sections.unsent[1]?.endMs).toBe(Date.parse('2026-11-27T08:45:00Z'));
  });

  it('keeps today’s synced entries and folds earlier days into one row each', () => {
    const sections = buildSyncSections(
      [
        event('WORK_START', '2026-11-26T06:05:00Z', 'SYNCED', {
          syncedAtMs: Date.parse('2026-11-26T16:02:00Z'),
        }),
        event('WORK_STOP', '2026-11-26T15:30:00Z', 'SYNCED', {
          syncedAtMs: Date.parse('2026-11-26T16:02:00Z'),
        }),
        event('WORK_START', '2026-11-27T06:12:00Z', 'SYNCED', {
          syncedAtMs: Date.parse('2026-11-27T06:12:05Z'),
        }),
      ],
      '2026-11-27',
      TZ,
    );
    expect(sections.sent.map((r) => [r.kind, r.date])).toEqual([
      ['event', '2026-11-27'],
      ['day', '2026-11-26'],
    ]);
    expect(sections.sent[1]?.syncedAtMs).toBe(Date.parse('2026-11-26T16:02:00Z'));
  });

  it('lists entries the server questioned apart, with the reason code and a flagged stop', () => {
    const sections = buildSyncSections(
      [
        event('BREAK_START', '2026-11-27T07:00:00Z', 'REJECTED', {
          resultCode: 'ATTENDANCE_INVALID_TRANSITION',
        }),
        event('WORK_STOP', '2026-11-27T15:24:00Z', 'NEEDS_REVIEW', { location: { status: 'UNAVAILABLE' } }),
      ],
      '2026-11-27',
      TZ,
    );
    expect(sections.attention.map((r) => [r.status, r.resultCode, r.withoutLocation])).toEqual([
      ['rejected', 'ATTENDANCE_INVALID_TRANSITION', undefined],
      ['review', undefined, true],
    ]);
    expect(sections.unsent).toEqual([]);
  });

  it('files the correction for a rejected late stop on the day its session started', () => {
    const sections = buildSyncSections(
      [
        event('WORK_START', '2026-11-26T20:00:00Z', 'SYNCED'),
        event('WORK_STOP', '2026-11-27T00:30:00Z', 'REJECTED', {
          resultCode: 'ATTENDANCE_INVALID_TRANSITION',
        }),
      ],
      '2026-11-27',
      TZ,
    );
    expect(sections.attention[0]).toMatchObject({
      type: 'WORK_STOP',
      status: 'rejected',
      sessionDate: '2026-11-26',
    });
  });
});
