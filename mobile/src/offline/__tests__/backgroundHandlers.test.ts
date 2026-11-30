import { handleAttendanceAction, parseAttendanceResponse } from '@/features/attendance/notificationActions';

import { runBackgroundSync, runNotificationAction, type BackgroundContext } from '../backgroundHandlers';
import { setDatabaseForTests } from '../db';
import { listEvents } from '../outbox';
import { saveSnapshot } from '../snapshot';
import { loadOfflineUser } from '../store';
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
    handleAction: handleAttendanceAction,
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
