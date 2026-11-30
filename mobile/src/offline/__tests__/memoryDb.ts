import type { SqlDatabase, SqlValue } from '../db';

interface NodeStatement {
  run(...params: SqlValue[]): { changes: number | bigint };
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
}

interface NodeDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
  close(): void;
}

/**
 * Real SQLite (Node's built-in `node:sqlite`) behind the expo-sqlite surface the app uses, so the
 * outbox SQL, constraints and migrations run for real in tests.
 */
export function createMemoryDatabase(): SqlDatabase & { close: () => void } {
  // Node built-in, loaded only in tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (path: string) => NodeDatabase;
  };
  const db = new DatabaseSync(':memory:');
  let depth = 0;
  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;
  return {
    execSync: (source) => db.exec(source),
    runSync: (source, params) => ({ changes: Number(db.prepare(source).run(...params).changes) }),
    getAllSync: <T>(source: string, params: SqlValue[]) =>
      db
        .prepare(source)
        .all(...params)
        .map((row) => plain<T>(row)),
    getFirstSync: <T>(source: string, params: SqlValue[]) => {
      const row = db.prepare(source).get(...params);
      return row === undefined ? null : plain<T>(row);
    },
    withTransactionSync: (task) => {
      if (depth > 0) {
        task();
        return;
      }
      depth += 1;
      db.exec('BEGIN');
      try {
        task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      } finally {
        depth -= 1;
      }
    },
    close: () => db.close(),
  };
}
