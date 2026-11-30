/**
 * The device database for attendance: the outbox, the last server snapshot and small per-user values.
 * Everything here is scoped by the local user ID; nothing is ever read without one.
 *
 * The synchronous expo-sqlite API is used on purpose: an attendance action is on disk before the
 * function that recorded it returns, so nothing after it (UI, network, a crash) can lose it.
 */

export type SqlValue = string | number | null;

/** The subset of expo-sqlite's SQLiteDatabase used here (tests plug in node:sqlite behind it). */
export interface SqlDatabase {
  execSync(source: string): void;
  runSync(source: string, params: SqlValue[]): { changes: number };
  getAllSync<T>(source: string, params: SqlValue[]): T[];
  getFirstSync<T>(source: string, params: SqlValue[]): T | null;
  withTransactionSync(task: () => void): void;
}

const DATABASE_NAME = 'attendance.db';

/** Each entry migrates from version `index` to `index + 1`. Never edit a shipped entry; append. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE outbox_events (
    client_event_id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    occurred_at_ms INTEGER NOT NULL,
    time_zone TEXT NOT NULL,
    job_site_id TEXT,
    job_site_name TEXT,
    location_json TEXT,
    voids_client_event_id TEXT,
    status TEXT NOT NULL CHECK (status IN ('SAVED','SENDING','SYNCED','FAILED','REJECTED','NEEDS_REVIEW')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at_ms INTEGER,
    last_attempt_at_ms INTEGER,
    result_code TEXT,
    error_reference TEXT,
    server_event_id TEXT,
    created_at_ms INTEGER NOT NULL,
    synced_at_ms INTEGER
  );
  CREATE INDEX outbox_user_status ON outbox_events (user_id, status, occurred_at_ms);
  CREATE INDEX outbox_user_time ON outbox_events (user_id, occurred_at_ms);
  CREATE TABLE attendance_snapshots (
    user_id TEXT PRIMARY KEY NOT NULL,
    snapshot_json TEXT NOT NULL,
    server_time_ms INTEGER NOT NULL,
    received_at_ms INTEGER NOT NULL
  );
  CREATE TABLE user_values (
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
  );
  `,
];

let database: SqlDatabase | null = null;

function migrate(db: SqlDatabase): void {
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    const sql = MIGRATIONS[version];
    if (sql === undefined) break;
    db.withTransactionSync(() => {
      db.execSync(sql);
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

function openDefault(): SqlDatabase {
  // Required lazily so plain unit tests never load the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
  const db = SQLite.openDatabaseSync(DATABASE_NAME);
  db.execSync('PRAGMA journal_mode = WAL');
  return db as unknown as SqlDatabase;
}

/** The migrated database, opened on first use. */
export function getDatabase(): SqlDatabase {
  if (!database) {
    const db = openDefault();
    migrate(db);
    database = db;
  }
  return database;
}

/** Tests: use an in-memory database (see `src/offline/__tests__/memoryDb.ts`). */
export function setDatabaseForTests(db: SqlDatabase | null): void {
  if (db) migrate(db);
  database = db;
}
