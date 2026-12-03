import { ApiError } from '@/api/errors';

import { setDatabaseForTests } from '../db';
import {
  appendEvent,
  applyResults,
  getEvent,
  listEvents,
  markSending,
  parseReviewVerdicts,
  toEventInput,
  unsentEvents,
  type ReviewVerdict,
} from '../outbox';
import {
  BATCH_SIZE,
  createSyncEngine,
  MAX_ATTEMPTS,
  REVIEW_CHECK_INTERVAL_MS,
  type SyncEngineDeps,
  type SyncRequest,
  type SyncResponse,
} from '../syncEngine';
import { snapshotFixture } from './fixtures';
import { createMemoryDatabase } from './memoryDb';

const ARBEN = 'user-arben';
const DARDAN = 'user-dardan';
const TZ = 'Europe/Berlin';
const T0 = Date.parse('2026-11-27T06:12:00Z');

type State = 'NOT_WORKING' | 'WORKING' | 'ON_BREAK';
const TRANSITIONS: Partial<Record<string, Partial<Record<State, State>>>> = {
  WORK_START: { NOT_WORKING: 'WORKING' },
  BREAK_START: { WORKING: 'ON_BREAK' },
  BREAK_END: { ON_BREAK: 'WORKING' },
  WORK_STOP: { WORKING: 'NOT_WORKING', ON_BREAK: 'NOT_WORKING' },
};

/** A server that behaves like the contract: dedup by clientEventId, state transitions, per-event verdicts. */
function createFakeServer() {
  const seen = new Map<string, SyncResponse['results'][number]>();
  const received: SyncRequest[] = [];
  let state: State = 'NOT_WORKING';
  const handle = (request: SyncRequest): SyncResponse => {
    received.push(request);
    const results = request.events.map((event) => {
      const previous = seen.get(event.clientEventId);
      if (previous) return { ...previous, status: 'DUPLICATE' as const };
      const next = TRANSITIONS[event.type]?.[state];
      const ok = next !== undefined;
      if (next) state = next;
      const result = ok
        ? { clientEventId: event.clientEventId, status: 'ACCEPTED' as const, eventId: `srv-${seen.size}` }
        : {
            clientEventId: event.clientEventId,
            status: 'REJECTED' as const,
            code: 'ATTENDANCE_INVALID_TRANSITION' as const,
            eventId: `srv-${seen.size}`,
          };
      seen.set(event.clientEventId, result);
      return result;
    });
    return { results, status: snapshotFixture({ state, serverTime: new Date(T0).toISOString() }) };
  };
  return {
    handle,
    received,
    get state() {
      return state;
    },
  };
}

let db: ReturnType<typeof createMemoryDatabase>;
let now: number;

beforeEach(() => {
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  now = T0;
});

afterEach(() => {
  setDatabaseForTests(null);
  db.close();
});

function makeEngine(overrides: Partial<SyncEngineDeps> = {}) {
  const snapshots: { userId: string; state: string }[] = [];
  const timers: { callback: () => void; ms: number }[] = [];
  const deps: SyncEngineDeps = {
    send: jest.fn(async () => {
      throw new Error('no server');
    }),
    getDeviceId: async () => 'device-1',
    now: () => now,
    isOnline: () => true,
    onSnapshot: (userId, status) => snapshots.push({ userId, state: status.state }),
    onOutboxChanged: jest.fn(),
    setTimer: (callback, ms) => {
      timers.push({ callback, ms });
      return timers.length;
    },
    clearTimer: jest.fn(),
    ...overrides,
  };
  return { engine: createSyncEngine(deps), deps, snapshots, timers };
}

const add = (userId: string, type: Parameters<typeof appendEvent>[1]['type'], minute: number) =>
  appendEvent(userId, { type, occurredAtMs: T0 + minute * 60_000, timeZone: TZ });

describe('sync engine', () => {
  it('sends unsent events sorted by occurredAt and stores the verdicts and snapshot', async () => {
    const server = createFakeServer();
    // Written out of order on purpose (e.g. a notification action raced the UI).
    const brk = add(ARBEN, 'BREAK_START', 30);
    const start = add(ARBEN, 'WORK_START', 0);
    const { engine, snapshots } = makeEngine({ send: async (r) => server.handle(r) });

    const outcome = await engine.sync(ARBEN, 'action');

    expect(outcome).toEqual({ kind: 'done', synced: 2, rejected: 0, needsReview: 0 });
    expect(server.received[0]?.events.map((e) => e.clientEventId)).toEqual([
      start.clientEventId,
      brk.clientEventId,
    ]);
    expect(server.received[0]?.deviceId).toBe('device-1');
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SYNCED');
    expect(snapshots).toEqual([{ userId: ARBEN, state: 'ON_BREAK' }]);
  });

  it('never sends another user’s events', async () => {
    const server = createFakeServer();
    add(DARDAN, 'WORK_START', 0);
    const mine = add(ARBEN, 'WORK_START', 1);
    const { engine } = makeEngine({ send: async (r) => server.handle(r) });
    await engine.sync(ARBEN, 'appOpen');
    expect(server.received.flatMap((r) => r.events.map((e) => e.clientEventId))).toEqual([
      mine.clientEventId,
    ]);
    expect(unsentEvents(DARDAN)).toHaveLength(1);
  });

  it('does not try, or count attempts, while offline', async () => {
    add(ARBEN, 'WORK_START', 0);
    const send = jest.fn();
    const { engine } = makeEngine({ send, isOnline: () => false });
    expect(await engine.sync(ARBEN, 'action')).toEqual({ kind: 'offline', pending: 1 });
    expect(send).not.toHaveBeenCalled();
    expect(unsentEvents(ARBEN)[0]).toMatchObject({ status: 'SAVED', attempts: 0 });
  });

  it('retries with backoff and turns rows FAILED after three failed sends, keeping them', async () => {
    const event = add(ARBEN, 'WORK_START', 0);
    const send = jest.fn(async () => {
      throw new ApiError({ kind: 'server', status: 503 });
    });
    const { engine, timers } = makeEngine({ send });

    const first = await engine.sync(ARBEN, 'action');
    expect(first.kind).toBe('failed');
    expect(getEvent(ARBEN, event.clientEventId)).toMatchObject({ status: 'SAVED', attempts: 1 });
    expect(timers).toHaveLength(1);
    expect(timers[0]?.ms).toBe(5_000);

    now += 5_000;
    timers[0]?.callback();
    await Promise.resolve();
    await engine.sync(ARBEN, 'retry');
    expect(getEvent(ARBEN, event.clientEventId)?.attempts).toBe(2);
    expect(timers.at(-1)?.ms).toBe(30_000);

    await engine.sync(ARBEN, 'retry');
    const failed = getEvent(ARBEN, event.clientEventId);
    expect(failed).toMatchObject({ status: 'FAILED', attempts: MAX_ATTEMPTS });
    expect(listEvents(ARBEN)).toHaveLength(1);
  });

  it('still sends FAILED rows on the next trigger, in their original order', async () => {
    const server = createFakeServer();
    const start = add(ARBEN, 'WORK_START', 0);
    let online = false;
    const send = jest.fn(async (request: SyncRequest) => {
      if (!online) throw new ApiError({ kind: 'network' });
      return server.handle(request);
    });
    const { engine } = makeEngine({ send });
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) await engine.sync(ARBEN, 'retry');
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('FAILED');

    const brk = add(ARBEN, 'BREAK_START', 30);
    online = true;
    await engine.sync(ARBEN, 'action');
    expect(server.received.at(-1)?.events.map((e) => e.clientEventId)).toEqual([
      start.clientEventId,
      brk.clientEventId,
    ]);
    expect(getEvent(ARBEN, brk.clientEventId)?.status).toBe('SYNCED');
  });

  it('treats DUPLICATE as synced when a reply was lost after the server stored the batch', async () => {
    const server = createFakeServer();
    const start = add(ARBEN, 'WORK_START', 0);
    let dropReply = true;
    const send = async (request: SyncRequest) => {
      const response = server.handle(request); // the server commits…
      if (dropReply) {
        dropReply = false;
        throw new ApiError({ kind: 'timeout' }); // …but the phone never hears back
      }
      return response;
    };
    const { engine } = makeEngine({ send });
    await engine.sync(ARBEN, 'action');
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SAVED');

    await engine.sync(ARBEN, 'retry');
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SYNCED');
    expect(server.state).toBe('WORKING'); // applied once, not twice
  });

  it('resends rows left SENDING by a crash between send and ack', async () => {
    const server = createFakeServer();
    const start = add(ARBEN, 'WORK_START', 0);
    // Previous process: marked SENDING, request reached the server, app killed before the reply.
    markSending(ARBEN, [start.clientEventId], now);
    server.handle({ deviceId: 'device-1', sentAt: '', events: [toEventInput(start)] });

    const { engine } = makeEngine({ send: async (r) => server.handle(r) });
    const outcome = await engine.sync(ARBEN, 'appOpen');
    expect(outcome.kind).toBe('done');
    expect(server.received.at(-1)?.events[0]?.clientEventId).toBe(start.clientEventId);
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SYNCED');
  });

  it('stores REJECTED and NEEDS_REVIEW verdicts and keeps going with later events', async () => {
    const server = createFakeServer();
    const strayBreak = add(ARBEN, 'BREAK_END', 0);
    const start = add(ARBEN, 'WORK_START', 1);
    const { engine } = makeEngine({ send: async (r) => server.handle(r) });
    const outcome = await engine.sync(ARBEN, 'action');
    expect(outcome).toMatchObject({ kind: 'done', synced: 1, rejected: 1 });
    expect(getEvent(ARBEN, strayBreak.clientEventId)).toMatchObject({
      status: 'REJECTED',
      resultCode: 'ATTENDANCE_INVALID_TRANSITION',
    });
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SYNCED');
  });

  it('keeps rows saved without counting an attempt when the session is gone', async () => {
    const start = add(ARBEN, 'WORK_START', 0);
    const send = async () => {
      throw new ApiError({ kind: 'http', status: 401, code: 'AUTH_REFRESH_INVALID' });
    };
    const { engine } = makeEngine({ send });
    expect((await engine.sync(ARBEN, 'action')).kind).toBe('unauthorized');
    expect(getEvent(ARBEN, start.clientEventId)).toMatchObject({ status: 'SAVED', attempts: 0 });
  });

  it('runs one sync at a time and sends events added during a run straight after', async () => {
    const server = createFakeServer();
    add(ARBEN, 'WORK_START', 0);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const send = jest.fn(async (request: SyncRequest) => {
      if (send.mock.calls.length === 1) await gate;
      return server.handle(request);
    });
    const { engine } = makeEngine({ send });

    const first = engine.sync(ARBEN, 'action');
    await Promise.resolve();
    const brk = add(ARBEN, 'BREAK_START', 30);
    const second = engine.sync(ARBEN, 'action');
    expect(second).toBe(first);
    release();
    await first;

    expect(send).toHaveBeenCalledTimes(2);
    expect(server.received[1]?.events.map((e) => e.clientEventId)).toEqual([brk.clientEventId]);
    expect(unsentEvents(ARBEN)).toHaveLength(0);
  });

  it('splits large queues into batches of at most 200', async () => {
    const server = createFakeServer();
    for (let i = 0; i < BATCH_SIZE + 5; i += 1) add(ARBEN, i % 2 === 0 ? 'WORK_START' : 'WORK_STOP', i);
    const { engine } = makeEngine({ send: async (r) => server.handle(r) });
    await engine.sync(ARBEN, 'reconnect');
    expect(server.received.map((r) => r.events.length)).toEqual([BATCH_SIZE, 5]);
    expect(unsentEvents(ARBEN)).toHaveLength(0);
  });
});

describe('events a supervisor reviews', () => {
  /** Two events the server put in review when they were sent. */
  function inReview() {
    const start = add(ARBEN, 'WORK_START', 0);
    const stop = add(ARBEN, 'WORK_STOP', 60);
    applyResults(
      ARBEN,
      [start, stop].map((event) => ({
        clientEventId: event.clientEventId,
        status: 'NEEDS_REVIEW' as const,
        eventId: `srv-${event.clientEventId}`,
      })),
      T0,
    );
    return { start, stop };
  }

  it('asks about rows still in review and stores what the supervisor decided', async () => {
    const { start, stop } = inReview();
    const checkVerdicts = jest.fn(async (ids: string[]): Promise<ReviewVerdict[]> => {
      expect(ids).toEqual([start.clientEventId, stop.clientEventId]);
      return [
        { clientEventId: start.clientEventId, status: 'ACCEPTED' },
        { clientEventId: stop.clientEventId, status: 'REJECTED', code: 'CORRECTION_INVALID' },
      ];
    });
    const { engine, deps } = makeEngine({ checkVerdicts });

    expect(await engine.sync(ARBEN, 'foreground')).toEqual({
      kind: 'done',
      synced: 0,
      rejected: 0,
      needsReview: 0,
      resolved: 2,
    });
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('SYNCED');
    expect(getEvent(ARBEN, stop.clientEventId)).toMatchObject({
      status: 'REJECTED',
      resultCode: 'CORRECTION_INVALID',
    });
    expect(deps.onOutboxChanged).toHaveBeenCalledWith(ARBEN);
  });

  it('keeps a row in review while the server still reviews it', async () => {
    const { start } = inReview();
    const { engine } = makeEngine({
      checkVerdicts: async (ids) =>
        ids.map((clientEventId) => ({ clientEventId, status: 'NEEDS_REVIEW' as const })),
    });
    const outcome = await engine.sync(ARBEN, 'foreground');
    expect(outcome).not.toHaveProperty('resolved');
    expect(getEvent(ARBEN, start.clientEventId)?.status).toBe('NEEDS_REVIEW');
  });

  it('asks at most once a minute, but straight away on Sync now', async () => {
    inReview();
    const checkVerdicts = jest.fn(async (): Promise<ReviewVerdict[]> => []);
    const { engine } = makeEngine({ checkVerdicts });

    await engine.sync(ARBEN, 'foreground');
    now += REVIEW_CHECK_INTERVAL_MS - 1000;
    await engine.sync(ARBEN, 'action');
    expect(checkVerdicts).toHaveBeenCalledTimes(1);

    await engine.sync(ARBEN, 'manual');
    expect(checkVerdicts).toHaveBeenCalledTimes(2);
    now += REVIEW_CHECK_INTERVAL_MS;
    await engine.sync(ARBEN, 'background');
    expect(checkVerdicts).toHaveBeenCalledTimes(3);
  });

  it('leaves the rows in review when the check fails, and the sync still succeeds', async () => {
    const { stop } = inReview();
    const { engine } = makeEngine({
      checkVerdicts: async () => {
        throw new ApiError({ kind: 'network' });
      },
    });
    expect((await engine.sync(ARBEN, 'foreground')).kind).toBe('done');
    expect(getEvent(ARBEN, stop.clientEventId)?.status).toBe('NEEDS_REVIEW');
  });

  it('does not ask while offline, when nothing is in review, or before unsent rows went out', async () => {
    const checkVerdicts = jest.fn(async (): Promise<ReviewVerdict[]> => []);
    const quiet = makeEngine({ checkVerdicts });
    await quiet.engine.sync(ARBEN, 'manual');
    expect(checkVerdicts).not.toHaveBeenCalled();

    inReview();
    const offline = makeEngine({ checkVerdicts, isOnline: () => false });
    await offline.engine.sync(ARBEN, 'manual');
    expect(checkVerdicts).not.toHaveBeenCalled();

    add(ARBEN, 'BREAK_START', 30);
    const failing = makeEngine({ checkVerdicts });
    expect((await failing.engine.sync(ARBEN, 'manual')).kind).toBe('failed');
    expect(checkVerdicts).not.toHaveBeenCalled();
  });

  it('reads the status answer as a list (or wrapped in results) and skips anything else', () => {
    const answer = [
      { clientEventId: 'a', status: 'ACCEPTED' },
      { clientEventId: 'b', status: 'REJECTED', code: 'CORRECTION_INVALID' },
      { clientEventId: 'c', status: 'SOMETHING_NEW' },
      { status: 'ACCEPTED' },
      'nonsense',
    ];
    const expected = [
      { clientEventId: 'a', status: 'ACCEPTED' },
      { clientEventId: 'b', status: 'REJECTED', code: 'CORRECTION_INVALID' },
    ];
    expect(parseReviewVerdicts(answer)).toEqual(expected);
    expect(parseReviewVerdicts({ results: answer })).toEqual(expected);
    expect(parseReviewVerdicts(null)).toEqual([]);
  });
});
