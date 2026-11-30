import { setDatabaseForTests } from '../db';
import {
  appendEvent,
  applyResults,
  attachAddress,
  countUnsent,
  getEvent,
  listEvents,
  markSending,
  pruneAcknowledged,
  recordFailedAttempt,
  recoverInterruptedSends,
  resetFailed,
  toEventInput,
  unsentEvents,
} from '../outbox';
import { clockOffsetMs, loadSnapshot, readUserValue, saveSnapshot, writeUserValue } from '../snapshot';
import { createMemoryDatabase } from './memoryDb';
import { snapshotFixture } from './fixtures';

const ARBEN = 'user-arben';
const DARDAN = 'user-dardan';
const T0 = Date.parse('2026-11-27T06:12:00Z');
const TZ = 'Europe/Berlin';

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  db = createMemoryDatabase();
  setDatabaseForTests(db);
});

afterEach(() => {
  setDatabaseForTests(null);
  db.close();
});

const location = { status: 'CAPTURED' as const, latitude: 51.36, longitude: 12.37, accuracyMeters: 8 };

describe('outbox store', () => {
  it('writes each action as SAVED with a UUID v4, the device time and the time zone', () => {
    const event = appendEvent(ARBEN, {
      type: 'WORK_START',
      occurredAtMs: T0,
      timeZone: TZ,
      jobSiteId: 'site-3',
      jobSiteName: 'Lot 3',
      location,
    });
    expect(event.clientEventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const stored = getEvent(ARBEN, event.clientEventId);
    expect(stored).toMatchObject({
      status: 'SAVED',
      type: 'WORK_START',
      occurredAt: '2026-11-27T06:12:00.000Z',
      timeZone: TZ,
      jobSiteId: 'site-3',
      location,
      attempts: 0,
    });
  });

  it('keeps every user’s rows to that user', () => {
    appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ });
    const dardans = appendEvent(DARDAN, { type: 'WORK_START', occurredAtMs: T0 + 1000, timeZone: TZ });

    expect(unsentEvents(ARBEN).map((e) => e.userId)).toEqual([ARBEN]);
    expect(countUnsent(ARBEN)).toBe(1);
    expect(getEvent(ARBEN, dardans.clientEventId)).toBeNull();

    // Arben's sync cannot touch Dardan's row, even with its ID.
    markSending(ARBEN, [dardans.clientEventId], T0);
    applyResults(ARBEN, [{ clientEventId: dardans.clientEventId, status: 'ACCEPTED' }], T0);
    expect(getEvent(DARDAN, dardans.clientEventId)?.status).toBe('SAVED');
  });

  it('refuses to read or write without a user', () => {
    expect(() => unsentEvents('')).toThrow();
    expect(() => appendEvent('', { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ })).toThrow();
  });

  it('returns unsent rows oldest first, whatever order they were written in', () => {
    appendEvent(ARBEN, { type: 'BREAK_START', occurredAtMs: T0 + 60_000, timeZone: TZ });
    appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ });
    expect(unsentEvents(ARBEN).map((e) => e.type)).toEqual(['WORK_START', 'BREAK_START']);
  });

  it('stores server verdicts and drops coordinates once the server has them', () => {
    const start = appendEvent(ARBEN, {
      type: 'WORK_START',
      occurredAtMs: T0,
      timeZone: TZ,
      location: { ...location, address: 'Georg-Schumann-Straße 118' },
    });
    const brk = appendEvent(ARBEN, { type: 'BREAK_START', occurredAtMs: T0 + 1, timeZone: TZ });
    const stop = appendEvent(ARBEN, { type: 'WORK_STOP', occurredAtMs: T0 + 2, timeZone: TZ });
    markSending(ARBEN, [start.clientEventId, brk.clientEventId, stop.clientEventId], T0);
    const applied = applyResults(
      ARBEN,
      [
        { clientEventId: start.clientEventId, status: 'DUPLICATE', eventId: 'srv-1' },
        { clientEventId: brk.clientEventId, status: 'REJECTED', code: 'ATTENDANCE_INVALID_TRANSITION' },
        {
          clientEventId: stop.clientEventId,
          status: 'NEEDS_REVIEW',
          code: 'ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE',
        },
      ],
      T0 + 5,
    );
    expect(applied).toEqual({ synced: 1, rejected: 1, needsReview: 1 });
    expect(getEvent(ARBEN, start.clientEventId)).toMatchObject({
      status: 'SYNCED',
      serverEventId: 'srv-1',
      location: { status: 'CAPTURED', address: 'Georg-Schumann-Straße 118' },
    });
    expect(getEvent(ARBEN, start.clientEventId)?.location?.latitude).toBeUndefined();
    expect(getEvent(ARBEN, brk.clientEventId)).toMatchObject({
      status: 'REJECTED',
      resultCode: 'ATTENDANCE_INVALID_TRANSITION',
    });
    expect(getEvent(ARBEN, stop.clientEventId)?.status).toBe('NEEDS_REVIEW');
    expect(countUnsent(ARBEN)).toBe(0);
  });

  it('counts failed sends with backoff and turns rows FAILED after the last attempt', () => {
    const event = appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ });
    const options = { nowMs: T0, maxAttempts: 3, retryDelayMs: (n: number) => n * 1000, reference: 'R-1' };
    recordFailedAttempt(ARBEN, [event.clientEventId], options);
    expect(getEvent(ARBEN, event.clientEventId)).toMatchObject({
      status: 'SAVED',
      attempts: 1,
      nextAttemptAtMs: T0 + 1000,
      errorReference: 'R-1',
    });
    recordFailedAttempt(ARBEN, [event.clientEventId], options);
    recordFailedAttempt(ARBEN, [event.clientEventId], options);
    const failed = getEvent(ARBEN, event.clientEventId);
    expect(failed).toMatchObject({ status: 'FAILED', attempts: 3 });
    expect(failed?.nextAttemptAtMs).toBeUndefined();
    // Still unsent: it keeps its place in the queue and is never deleted.
    expect(unsentEvents(ARBEN)).toHaveLength(1);

    expect(resetFailed(ARBEN)).toBe(1);
    expect(getEvent(ARBEN, event.clientEventId)).toMatchObject({ status: 'SAVED', attempts: 0 });
  });

  it('puts rows that were in flight when the app died back in the queue', () => {
    const event = appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ });
    markSending(ARBEN, [event.clientEventId], T0);
    expect(getEvent(ARBEN, event.clientEventId)?.status).toBe('SENDING');
    expect(recoverInterruptedSends(DARDAN)).toBe(0);
    expect(recoverInterruptedSends(ARBEN)).toBe(1);
    expect(getEvent(ARBEN, event.clientEventId)?.status).toBe('SAVED');
  });

  it('adds an address only while the row is still waiting and has a position', () => {
    const start = appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: TZ, location });
    const noFix = appendEvent(ARBEN, {
      type: 'WORK_STOP',
      occurredAtMs: T0 + 1,
      timeZone: TZ,
      location: { status: 'UNAVAILABLE' },
    });
    expect(attachAddress(ARBEN, start.clientEventId, 'Georg-Schumann-Straße 118')).toBe(true);
    expect(getEvent(ARBEN, start.clientEventId)?.location?.address).toBe('Georg-Schumann-Straße 118');
    expect(attachAddress(ARBEN, noFix.clientEventId, 'x')).toBe(false);
    markSending(ARBEN, [start.clientEventId], T0);
    expect(attachAddress(ARBEN, start.clientEventId, 'other')).toBe(false);
  });

  it('prunes old acknowledged rows but never unsent ones', () => {
    const old = T0 - 10 * 24 * 3600_000;
    const synced = appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: old, timeZone: TZ });
    const unsent = appendEvent(ARBEN, { type: 'WORK_STOP', occurredAtMs: old + 1, timeZone: TZ });
    applyResults(ARBEN, [{ clientEventId: synced.clientEventId, status: 'ACCEPTED' }], T0);
    pruneAcknowledged(ARBEN, T0);
    expect(listEvents(ARBEN).map((e) => e.clientEventId)).toEqual([unsent.clientEventId]);
  });

  it('sends only contract fields, with optional fields absent', () => {
    const event = appendEvent(ARBEN, {
      type: 'BREAK_START',
      occurredAtMs: T0,
      timeZone: TZ,
      jobSiteName: 'display only',
    });
    expect(toEventInput(event)).toEqual({
      clientEventId: event.clientEventId,
      type: 'BREAK_START',
      occurredAt: '2026-11-27T06:12:00.000Z',
      timeZone: TZ,
    });
  });
});

describe('snapshot store', () => {
  it('keeps one snapshot per user with the clock offset', () => {
    const status = snapshotFixture({ serverTime: '2026-11-27T10:14:18Z' });
    const receivedAt = Date.parse('2026-11-27T10:14:08Z'); // phone 10 s behind
    saveSnapshot(ARBEN, status, receivedAt);
    const stored = loadSnapshot(ARBEN);
    expect(stored?.status.state).toBe(status.state);
    expect(stored && clockOffsetMs(stored)).toBe(10_000);
    expect(loadSnapshot(DARDAN)).toBeNull();
  });

  it('keeps small values per user', () => {
    writeUserValue(ARBEN, 'jobSite', 'site-3');
    expect(readUserValue(ARBEN, 'jobSite')).toBe('site-3');
    expect(readUserValue(DARDAN, 'jobSite')).toBeNull();
    writeUserValue(ARBEN, 'jobSite', null);
    expect(readUserValue(ARBEN, 'jobSite')).toBeNull();
  });
});
