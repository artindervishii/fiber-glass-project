import {
  handleAttendanceAction,
  notePress,
  parseAttendanceResponse,
} from '@/features/attendance/notificationActions';

import {
  createSerialQueue,
  runBackgroundSync,
  runNotificationAction,
  runPendingAction,
  type BackgroundContext,
} from '../backgroundHandlers';
import { setDatabaseForTests } from '../db';
import { appendEvent, listEvents } from '../outbox';
import { saveSnapshot } from '../snapshot';
import { loadOfflineUser } from '../store';
import { createSyncEngine, type SyncRequest, type SyncResponse } from '../syncEngine';
import { workingSnapshot } from './fixtures';
import { createMemoryDatabase } from './memoryDb';

jest.mock('@/offline/sync', () => ({
  requestSync: jest.fn(async () => null),
  activeUserId: () => null,
  ATTENDANCE_STATUS_KEY: ['attendance', 'status'],
  TIMESHEETS_KEY: ['timesheets'],
}));
jest.mock('@/features/attendance/notifications', () => ({
  ...jest.requireActual('@/features/attendance/notifications'),
  scheduleReminders: jest.fn(async () => undefined),
  showOngoing: jest.fn(async () => undefined),
  hideOngoing: jest.fn(async () => undefined),
}));

const ARBEN = 'user-arben';
const DARDAN = 'user-dardan';

function press(actionIdentifier: string, userId = ARBEN, date = 1000) {
  const data = { source: 'attendance', presentation: 'ongoing', kind: 'ongoing', userId };
  // The shape the native side hands to the background task: local data arrives as a JSON string.
  return {
    actionIdentifier,
    notification: {
      date,
      request: { identifier: 'attendance-ongoing', content: { dataString: JSON.stringify(data) } },
    },
  };
}

function context(signedIn: string | null, overrides: Partial<BackgroundContext> = {}) {
  const calls: string[] = [];
  const ctx: BackgroundContext = {
    readSignedInUserId: async () => signedIn,
    prepare: async (userId) => {
      calls.push(`prepare:${userId}`);
      loadOfflineUser(userId);
    },
    sync: jest.fn(async (userId: string) => {
      calls.push(`sync:${userId}`);
      return { kind: 'done' as const, synced: 0, rejected: 0, needsReview: 0 };
    }),
    clearNotifications: jest.fn(async () => {
      calls.push('clear');
    }),
    refreshNotifications: jest.fn(async (userId: string) => {
      calls.push(`refresh:${userId}`);
    }),
    parseAction: parseAttendanceResponse,
    pendingAction: () => null,
    handleAction: handleAttendanceAction,
    serial: createSerialQueue(),
    ...overrides,
  };
  return { ctx, calls };
}

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-27T10:44:00Z'));
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  saveSnapshot(ARBEN, workingSnapshot('2026-11-27T10:44:00Z'), Date.parse('2026-11-27T10:44:00Z'));
});

afterEach(() => {
  loadOfflineUser(null);
  setDatabaseForTests(null);
  db.close();
  jest.useRealTimers();
});

describe('background sync task', () => {
  it('syncs only the user signed in per secure storage', async () => {
    const { ctx, calls } = context(ARBEN);
    expect(await runBackgroundSync(ctx)).toBe('done');
    expect(calls).toEqual([`prepare:${ARBEN}`, `sync:${ARBEN}`]);
  });

  it('does nothing but remove the ongoing notification when nobody is signed in', async () => {
    const { ctx, calls } = context(null);
    expect(await runBackgroundSync(ctx)).toBe('noUser');
    expect(calls).toEqual(['clear']);
  });

  it('reports a failed send without throwing (the rows stay saved for the next try)', async () => {
    const { ctx } = context(ARBEN, {
      sync: async () => ({ kind: 'offline' as const, pending: 2 }),
    });
    expect(await runBackgroundSync(ctx)).toBe('offline');
  });
});

describe('notification action task (app in the background or killed)', () => {
  it('Break writes BREAK_START to the signed-in user’s outbox and sends it before returning', async () => {
    const { ctx, calls } = context(ARBEN);
    expect(await runNotificationAction(press('ATTENDANCE_BREAK'), ctx)).toBe('handled');
    expect(listEvents(ARBEN).map((e) => [e.type, e.status])).toEqual([['BREAK_START', 'SAVED']]);
    expect(calls.at(-1)).toBe(`sync:${ARBEN}`);
  });

  it('a press delivered twice is recorded once', async () => {
    const { ctx } = context(ARBEN);
    await runNotificationAction(press('ATTENDANCE_BREAK'), ctx);
    expect(await runNotificationAction(press('ATTENDANCE_BREAK'), ctx)).toBe('skipped');
    expect(listEvents(ARBEN)).toHaveLength(1);
  });

  it('ignores a leftover notification of another user and shows the current user’s state', async () => {
    const { ctx, calls } = context(DARDAN);
    expect(await runNotificationAction(press('ATTENDANCE_BREAK', ARBEN), ctx)).toBe('otherUser');
    expect(listEvents(ARBEN)).toEqual([]);
    expect(listEvents(DARDAN)).toEqual([]);
    expect(calls).toEqual([`prepare:${DARDAN}`, `refresh:${DARDAN}`]);
  });

  it('with nobody signed in, records nothing and removes the notification', async () => {
    const { ctx, calls } = context(null);
    expect(await runNotificationAction(press('ATTENDANCE_RESUME'), ctx)).toBe('noUser');
    expect(listEvents(ARBEN)).toEqual([]);
    expect(calls).toEqual(['clear']);
  });

  it('leaves other notifications alone', async () => {
    const { ctx, calls } = context(ARBEN);
    const push = {
      actionIdentifier: 'x',
      notification: { request: { content: { data: { type: 'LEAVE' } } } },
    };
    expect(await runNotificationAction(push, ctx)).toBe('notOurs');
    expect(calls).toEqual([]);
  });
});

describe('a press and the periodic sync starting the runtime together', () => {
  /** The real sync engine with a network send that waits until the test lets it answer. */
  function gatedEngine() {
    const sent: SyncRequest[] = [];
    const gates: (() => void)[] = [];
    const engine = createSyncEngine({
      send: (request) => {
        sent.push(request);
        return new Promise<SyncResponse>((resolve) => {
          gates.push(() =>
            resolve({
              results: request.events.map((event, index) => ({
                clientEventId: event.clientEventId,
                status: 'ACCEPTED' as const,
                eventId: `srv-${sent.length}-${index}`,
              })),
              status: workingSnapshot('2026-11-27T10:44:00Z'),
            }),
          );
        });
      },
      getDeviceId: async () => 'device-1',
      now: () => Date.now(),
      isOnline: () => true,
      onSnapshot: () => undefined,
      onOutboxChanged: () => undefined,
    });
    const answerNext = async () => {
      // Let the engine reach its next send, then answer it.
      for (let i = 0; i < 20 && gates.length === 0; i += 1) await Promise.resolve();
      gates.shift()?.();
    };
    return { engine, sent, answerNext };
  }

  /** Lets queued promise callbacks run (fake timers do not touch promises). */
  async function settle() {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  }

  it('records the press while the sync is still sending, then sends it right after', async () => {
    // Something already waiting to go out, so the periodic sync is mid-send when the press arrives.
    appendEvent(ARBEN, {
      type: 'LIMIT_CONFIRMED',
      occurredAtMs: Date.parse('2026-11-27T10:40:00Z'),
      timeZone: 'Europe/Berlin',
    });
    const { engine, sent, answerNext } = gatedEngine();
    let preparing = 0;
    let overlapped = false;
    const { ctx } = context(ARBEN, {
      prepare: async (userId) => {
        preparing += 1;
        if (preparing > 1) overlapped = true;
        await Promise.resolve();
        loadOfflineUser(userId);
        preparing -= 1;
      },
      sync: (userId) => engine.sync(userId, 'background'),
    });

    const periodic = runBackgroundSync(ctx);
    const pressed = runNotificationAction(press('ATTENDANCE_BREAK', ARBEN, 3000), ctx);
    await settle();

    // The first send is still waiting for the server, and the press is already in the outbox.
    expect(sent.map((request) => request.events.map((e) => e.type))).toEqual([['LIMIT_CONFIRMED']]);
    expect(listEvents(ARBEN).map((e) => e.type)).toEqual(['LIMIT_CONFIRMED', 'BREAK_START']);
    expect(overlapped).toBe(false);

    await answerNext();
    await answerNext();
    expect(await Promise.all([periodic, pressed])).toEqual(['done', 'handled']);
    expect(sent.map((request) => request.events.map((e) => e.type))).toEqual([
      ['LIMIT_CONFIRMED'],
      ['BREAK_START'],
    ]);
    expect(listEvents(ARBEN).map((e) => e.status)).toEqual(['SYNCED', 'SYNCED']);
  });

  it('handles a press whose own task never ran during the sync that started with it', async () => {
    const lost = press('ATTENDANCE_BREAK', ARBEN, 4000);
    const { ctx, calls } = context(ARBEN, { pendingAction: () => parseAttendanceResponse(lost) });

    expect(await runBackgroundSync(ctx)).toBe('done');
    expect(listEvents(ARBEN).map((e) => e.type)).toEqual(['BREAK_START']);
    expect(calls).toEqual([`prepare:${ARBEN}`, `sync:${ARBEN}`]);

    // If the task turns up after all, the press is not recorded twice.
    expect(await runNotificationAction(lost, ctx)).toBe('skipped');
    expect(listEvents(ARBEN)).toHaveLength(1);
  });

  it('handles the press that started the runtime at start-up and skips its late task', async () => {
    const first = press('ATTENDANCE_BREAK', ARBEN, 5000);
    const { ctx } = context(ARBEN, { pendingAction: () => parseAttendanceResponse(first) });

    expect(await runPendingAction(ctx)).toBe('handled');
    expect(await runNotificationAction(first, ctx)).toBe('skipped');
    expect(listEvents(ARBEN).map((e) => e.type)).toEqual(['BREAK_START']);
  });

  it('records the press at the moment the runtime first saw it, not when it was handled', async () => {
    const pressed = press('ATTENDANCE_BREAK', ARBEN, 6000);
    const seen = Date.parse('2026-11-27T10:44:00Z');
    const parsed = parseAttendanceResponse(pressed);
    if (parsed) notePress(parsed.key, seen);
    jest.setSystemTime(new Date('2026-11-27T10:44:09Z'));
    const { ctx } = context(ARBEN);

    expect(await runNotificationAction(pressed, ctx)).toBe('handled');
    expect(listEvents(ARBEN).map((e) => e.occurredAtMs)).toEqual([seen]);
  });

  it('a failed run does not block the next one in the queue', async () => {
    const serial = createSerialQueue();
    const failed = serial(async () => {
      throw new Error('storage');
    });
    await expect(failed).rejects.toThrow('storage');
    expect(await serial(async () => 'next')).toBe('next');
  });
});
