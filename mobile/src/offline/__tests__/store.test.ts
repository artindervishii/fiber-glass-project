import { setDatabaseForTests } from '../db';
import { appendEvent } from '../outbox';
import { loadSnapshot } from '../snapshot';
import { loadOfflineUser, reloadOfflineEvents, storeSnapshot, useOfflineStore } from '../store';
import { snapshotFixture } from './fixtures';
import { createMemoryDatabase } from './memoryDb';

const ARBEN = 'user-arben';
const DARDAN = 'user-dardan';
const T0 = Date.parse('2026-11-27T06:12:00Z');

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  db = createMemoryDatabase();
  setDatabaseForTests(db);
});

afterEach(() => {
  loadOfflineUser(null);
  setDatabaseForTests(null);
  db.close();
});

describe('offline store and users on one phone', () => {
  it('shows only the signed-in user’s unsent events and keeps them across sign-out', () => {
    appendEvent(ARBEN, { type: 'WORK_START', occurredAtMs: T0, timeZone: 'Europe/Berlin' });
    loadOfflineUser(ARBEN, T0);
    expect(useOfflineStore.getState().unsentCount).toBe(1);

    // Arben signs out; Dardan signs in on the same phone.
    loadOfflineUser(null);
    expect(useOfflineStore.getState().events).toEqual([]);
    loadOfflineUser(DARDAN, T0);
    expect(useOfflineStore.getState().events).toEqual([]);
    expect(useOfflineStore.getState().unsentCount).toBe(0);

    // A late reload for Arben (e.g. a sync step finishing) must not leak into Dardan's view.
    reloadOfflineEvents(ARBEN, T0);
    expect(useOfflineStore.getState().events).toEqual([]);

    // Arben signs in again: his entry is still there, waiting to be sent.
    loadOfflineUser(ARBEN, T0);
    expect(useOfflineStore.getState().events.map((e) => e.userId)).toEqual([ARBEN]);
  });

  it('stores a snapshot for its own user only and drops replies older than the one held', () => {
    loadOfflineUser(DARDAN, T0);
    storeSnapshot(ARBEN, snapshotFixture({ state: 'WORKING' }), T0);
    expect(useOfflineStore.getState().snapshot).toBeNull();
    expect(loadSnapshot(ARBEN)?.status.state).toBe('WORKING');

    loadOfflineUser(ARBEN, T0);
    // A GET that started before the snapshot from a sync must not step the state back.
    expect(storeSnapshot(ARBEN, snapshotFixture({ state: 'NOT_WORKING' }), T0 + 50, T0 - 100)).toBe(false);
    expect(useOfflineStore.getState().snapshot?.status.state).toBe('WORKING');
    expect(storeSnapshot(ARBEN, snapshotFixture({ state: 'ON_BREAK' }), T0 + 60, T0 + 10)).toBe(true);
    expect(useOfflineStore.getState().snapshot?.status.state).toBe('ON_BREAK');
  });
});
