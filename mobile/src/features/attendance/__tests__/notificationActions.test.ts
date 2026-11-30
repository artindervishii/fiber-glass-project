import { setDatabaseForTests } from '@/offline/db';
import { listEvents } from '@/offline/outbox';
import { saveSnapshot } from '@/offline/snapshot';
import { loadOfflineUser } from '@/offline/store';
import { workingSnapshot } from '@/offline/__tests__/fixtures';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';

import { handleAttendanceAction, parseAttendanceResponse, useStopRequest } from '../notificationActions';

jest.mock('@/offline/sync', () => ({
  requestSync: jest.fn(async () => null),
  activeUserId: () => null,
  ATTENDANCE_STATUS_KEY: ['attendance', 'status'],
  TIMESHEETS_KEY: ['timesheets'],
}));
jest.mock('../notifications', () => ({
  ...jest.requireActual('../notifications'),
  scheduleReminders: jest.fn(async () => undefined),
  showOngoing: jest.fn(async () => undefined),
  hideOngoing: jest.fn(async () => undefined),
}));

const USER = 'user-arben';
const data = { source: 'attendance', kind: 'ongoing', userId: USER, state: 'WORKING' };

/** What the JS listener receives. */
function listenerResponse(actionIdentifier: string, date = 1000) {
  return {
    actionIdentifier,
    notification: { date, request: { identifier: 'attendance-ongoing', content: { data } } },
  };
}

/** What the background task receives from the native side (local data as a JSON string). */
function taskPayload(actionIdentifier: string, date = 1000) {
  return {
    actionIdentifier,
    notification: {
      date,
      request: { identifier: 'attendance-ongoing', content: { dataString: JSON.stringify(data) } },
    },
  };
}

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-27T10:44:00Z'));
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  saveSnapshot(USER, workingSnapshot('2026-11-27T10:44:00Z'), Date.parse('2026-11-27T10:44:00Z'));
  loadOfflineUser(USER);
});

afterEach(() => {
  loadOfflineUser(null);
  setDatabaseForTests(null);
  db.close();
  jest.useRealTimers();
  useStopRequest.setState({ requestedAt: null });
});

describe('ongoing notification actions', () => {
  it('reads both the listener and the background task shapes, and ignores other notifications', () => {
    expect(parseAttendanceResponse(listenerResponse('ATTENDANCE_BREAK'))?.data.userId).toBe(USER);
    expect(parseAttendanceResponse(taskPayload('ATTENDANCE_BREAK'))?.actionIdentifier).toBe(
      'ATTENDANCE_BREAK',
    );
    expect(parseAttendanceResponse({ data: taskPayload('ATTENDANCE_RESUME') })?.actionIdentifier).toBe(
      'ATTENDANCE_RESUME',
    );
    expect(
      parseAttendanceResponse({
        actionIdentifier: 'x',
        notification: { request: { content: { data: { type: 'LEAVE_DECIDED' } } } },
      }),
    ).toBeNull();
  });

  it('Break writes to the outbox like the button on Home, once per press', async () => {
    const parsed = parseAttendanceResponse(taskPayload('ATTENDANCE_BREAK'));
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(await handleAttendanceAction(parsed, USER)).toBe(true);
    // The same press delivered again (task and listener): nothing more is written.
    expect(await handleAttendanceAction(parsed, USER)).toBe(false);
    expect(listEvents(USER).map((e) => e.type)).toEqual(['BREAK_START']);

    jest.setSystemTime(new Date('2026-11-27T11:14:00Z'));
    const resume = parseAttendanceResponse(listenerResponse('ATTENDANCE_RESUME', 2000));
    if (resume) await handleAttendanceAction(resume, USER);
    expect(listEvents(USER).map((e) => e.type)).toEqual(['BREAK_START', 'BREAK_END']);
  });

  it('does nothing for another user who signed in since', async () => {
    const parsed = parseAttendanceResponse(taskPayload('ATTENDANCE_BREAK'));
    if (!parsed) throw new Error('not parsed');
    expect(await handleAttendanceAction(parsed, 'user-dardan')).toBe(false);
    expect(await handleAttendanceAction(parsed, null)).toBe(false);
    expect(listEvents(USER)).toEqual([]);
    expect(listEvents('user-dardan')).toEqual([]);
  });

  it('Stop never stops by itself: it asks Home for the confirmation', async () => {
    const parsed = parseAttendanceResponse(listenerResponse('ATTENDANCE_STOP'));
    if (!parsed) throw new Error('not parsed');
    expect(await handleAttendanceAction(parsed, USER)).toBe(true);
    expect(listEvents(USER)).toEqual([]);
    expect(useStopRequest.getState().requestedAt).not.toBeNull();
  });
});
