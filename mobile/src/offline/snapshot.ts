import type { components } from '@/api/schema';

import { getDatabase } from './db';

export type AttendanceStatus = components['schemas']['AttendanceStatusResponse'];

export interface StoredSnapshot {
  status: AttendanceStatus;
  /** `serverTime` of the snapshot, epoch ms. */
  serverTimeMs: number;
  /** Device clock when it arrived, epoch ms. */
  receivedAtMs: number;
}

/**
 * Server clock minus device clock. Add it to device time to get server time: elapsed time is shown
 * on the server's clock so a wrong phone clock cannot shift the timer.
 */
export function clockOffsetMs(snapshot: Pick<StoredSnapshot, 'serverTimeMs' | 'receivedAtMs'>): number {
  return snapshot.serverTimeMs - snapshot.receivedAtMs;
}

export function saveSnapshot(userId: string, status: AttendanceStatus, receivedAtMs: number): StoredSnapshot {
  if (!userId) throw new Error('Snapshot access needs the signed-in user ID');
  const parsed = Date.parse(status.serverTime);
  const serverTimeMs = Number.isNaN(parsed) ? receivedAtMs : parsed;
  getDatabase().runSync(
    `INSERT INTO attendance_snapshots (user_id, snapshot_json, server_time_ms, received_at_ms)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET snapshot_json = excluded.snapshot_json,
       server_time_ms = excluded.server_time_ms, received_at_ms = excluded.received_at_ms`,
    [userId, JSON.stringify(status), serverTimeMs, receivedAtMs],
  );
  return { status, serverTimeMs, receivedAtMs };
}

export function loadSnapshot(userId: string): StoredSnapshot | null {
  if (!userId) throw new Error('Snapshot access needs the signed-in user ID');
  const row = getDatabase().getFirstSync<{
    snapshot_json: string;
    server_time_ms: number;
    received_at_ms: number;
  }>('SELECT snapshot_json, server_time_ms, received_at_ms FROM attendance_snapshots WHERE user_id = ?', [
    userId,
  ]);
  if (!row) return null;
  return {
    status: JSON.parse(row.snapshot_json) as AttendanceStatus,
    serverTimeMs: row.server_time_ms,
    receivedAtMs: row.received_at_ms,
  };
}

/** Small per-user values (last sync time, chosen job site, dismissed notices). */
export function readUserValue(userId: string, key: string): string | null {
  if (!userId) return null;
  const row = getDatabase().getFirstSync<{ value: string }>(
    'SELECT value FROM user_values WHERE user_id = ? AND key = ?',
    [userId, key],
  );
  return row?.value ?? null;
}

export function writeUserValue(userId: string, key: string, value: string | null): void {
  if (!userId) throw new Error('User values need the signed-in user ID');
  if (value === null) {
    getDatabase().runSync('DELETE FROM user_values WHERE user_id = ? AND key = ?', [userId, key]);
    return;
  }
  getDatabase().runSync(
    `INSERT INTO user_values (user_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`,
    [userId, key, value],
  );
}

export function readUserJson<T>(userId: string, key: string): T | null {
  const raw = readUserValue(userId, key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export function writeUserJson(userId: string, key: string, value: unknown): void {
  writeUserValue(userId, key, value === null || value === undefined ? null : JSON.stringify(value));
}
