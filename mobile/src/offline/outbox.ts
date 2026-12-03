import * as Crypto from 'expo-crypto';

import type { components } from '@/api/schema';

import { getDatabase, type SqlValue } from './db';

export type AttendanceEventType = components['schemas']['AttendanceEventInput']['type'];
export type LocationInput = components['schemas']['LocationInput'];
export type SyncResult = components['schemas']['AttendanceSyncResult'];
export type AttendanceEventInput = components['schemas']['AttendanceEventInput'];

/**
 * Local life of an outbox row (CLAUDE.md "Offline sync contract"):
 * SAVED → SENDING → SYNCED | FAILED (after 3 attempts, user can retry) | REJECTED / NEEDS_REVIEW (server verdict).
 */
export type OutboxStatus = 'SAVED' | 'SENDING' | 'SYNCED' | 'FAILED' | 'REJECTED' | 'NEEDS_REVIEW';

/** Not yet acknowledged by the server: these are applied on top of the last snapshot and are sent. */
export const UNSENT_STATUSES: readonly OutboxStatus[] = ['SAVED', 'SENDING', 'FAILED'];

export interface OutboxEvent {
  clientEventId: string;
  userId: string;
  type: AttendanceEventType;
  /** Device clock, ISO-8601 UTC. Hours are computed from this, never from when it reached the server. */
  occurredAt: string;
  occurredAtMs: number;
  timeZone: string;
  jobSiteId?: string;
  /** For the sync screen only; never sent. */
  jobSiteName?: string;
  location?: LocationInput;
  voidsClientEventId?: string;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAtMs?: number;
  lastAttemptAtMs?: number;
  resultCode?: string;
  errorReference?: string;
  serverEventId?: string;
  createdAtMs: number;
  syncedAtMs?: number;
}

export interface NewOutboxEvent {
  type: AttendanceEventType;
  occurredAtMs: number;
  timeZone: string;
  jobSiteId?: string;
  jobSiteName?: string;
  location?: LocationInput;
  voidsClientEventId?: string;
}

interface Row {
  client_event_id: string;
  user_id: string;
  type: AttendanceEventType;
  occurred_at: string;
  occurred_at_ms: number;
  time_zone: string;
  job_site_id: string | null;
  job_site_name: string | null;
  location_json: string | null;
  voids_client_event_id: string | null;
  status: OutboxStatus;
  attempts: number;
  next_attempt_at_ms: number | null;
  last_attempt_at_ms: number | null;
  result_code: string | null;
  error_reference: string | null;
  server_event_id: string | null;
  created_at_ms: number;
  synced_at_ms: number | null;
}

function parseLocation(json: string | null): LocationInput | undefined {
  if (!json) return undefined;
  return JSON.parse(json) as LocationInput;
}

function fromRow(row: Row): OutboxEvent {
  return {
    clientEventId: row.client_event_id,
    userId: row.user_id,
    type: row.type,
    occurredAt: row.occurred_at,
    occurredAtMs: row.occurred_at_ms,
    timeZone: row.time_zone,
    ...(row.job_site_id ? { jobSiteId: row.job_site_id } : {}),
    ...(row.job_site_name ? { jobSiteName: row.job_site_name } : {}),
    ...(row.location_json ? { location: parseLocation(row.location_json) } : {}),
    ...(row.voids_client_event_id ? { voidsClientEventId: row.voids_client_event_id } : {}),
    status: row.status,
    attempts: row.attempts,
    ...(row.next_attempt_at_ms !== null ? { nextAttemptAtMs: row.next_attempt_at_ms } : {}),
    ...(row.last_attempt_at_ms !== null ? { lastAttemptAtMs: row.last_attempt_at_ms } : {}),
    ...(row.result_code ? { resultCode: row.result_code } : {}),
    ...(row.error_reference ? { errorReference: row.error_reference } : {}),
    ...(row.server_event_id ? { serverEventId: row.server_event_id } : {}),
    createdAtMs: row.created_at_ms,
    ...(row.synced_at_ms !== null ? { syncedAtMs: row.synced_at_ms } : {}),
  };
}

/** Keeps status and address for display; the coordinates are only needed until the server has them. */
function withoutCoordinates(json: string | null): string | null {
  const location = parseLocation(json);
  if (!location) return null;
  const { latitude: _lat, longitude: _lon, accuracyMeters: _acc, ...rest } = location;
  return JSON.stringify(rest);
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

function requireUser(userId: string): void {
  if (!userId) throw new Error('Outbox access needs the signed-in user ID');
}

/**
 * Writes one attendance action to disk as SAVED and returns it. This is the first thing every
 * action does; the UI, notifications and the network come after.
 */
export function appendEvent(userId: string, input: NewOutboxEvent, nowMs: number = Date.now()): OutboxEvent {
  requireUser(userId);
  const clientEventId = Crypto.randomUUID();
  const occurredAt = new Date(input.occurredAtMs).toISOString();
  getDatabase().runSync(
    `INSERT INTO outbox_events (client_event_id, user_id, type, occurred_at, occurred_at_ms, time_zone,
       job_site_id, job_site_name, location_json, voids_client_event_id, status, attempts, created_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SAVED', 0, ?)`,
    [
      clientEventId,
      userId,
      input.type,
      occurredAt,
      input.occurredAtMs,
      input.timeZone,
      input.jobSiteId ?? null,
      input.jobSiteName ?? null,
      input.location ? JSON.stringify(input.location) : null,
      input.voidsClientEventId ?? null,
      nowMs,
    ],
  );
  return {
    clientEventId,
    userId,
    type: input.type,
    occurredAt,
    occurredAtMs: input.occurredAtMs,
    timeZone: input.timeZone,
    ...(input.jobSiteId ? { jobSiteId: input.jobSiteId } : {}),
    ...(input.jobSiteName ? { jobSiteName: input.jobSiteName } : {}),
    ...(input.location ? { location: input.location } : {}),
    ...(input.voidsClientEventId ? { voidsClientEventId: input.voidsClientEventId } : {}),
    status: 'SAVED',
    attempts: 0,
    createdAtMs: nowMs,
  };
}

/** Events of this user only, oldest first. */
export function listEvents(
  userId: string,
  options: { statuses?: readonly OutboxStatus[]; sinceMs?: number } = {},
): OutboxEvent[] {
  requireUser(userId);
  const where: string[] = ['user_id = ?'];
  const params: SqlValue[] = [userId];
  if (options.statuses && options.statuses.length > 0) {
    where.push(`status IN (${placeholders(options.statuses.length)})`);
    params.push(...options.statuses);
  }
  if (options.sinceMs !== undefined) {
    where.push('occurred_at_ms >= ?');
    params.push(options.sinceMs);
  }
  return getDatabase()
    .getAllSync<Row>(
      `SELECT * FROM outbox_events WHERE ${where.join(' AND ')} ORDER BY occurred_at_ms ASC, created_at_ms ASC`,
      params,
    )
    .map(fromRow);
}

/** Events the server has not acknowledged yet, oldest first: what goes out next. */
export function unsentEvents(userId: string): OutboxEvent[] {
  return listEvents(userId, { statuses: UNSENT_STATUSES });
}

export function countUnsent(userId: string): number {
  requireUser(userId);
  const row = getDatabase().getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM outbox_events WHERE user_id = ? AND status IN ('SAVED','SENDING','FAILED')`,
    [userId],
  );
  return row?.n ?? 0;
}

export function getEvent(userId: string, clientEventId: string): OutboxEvent | null {
  requireUser(userId);
  const row = getDatabase().getFirstSync<Row>(
    'SELECT * FROM outbox_events WHERE user_id = ? AND client_event_id = ?',
    [userId, clientEventId],
  );
  return row ? fromRow(row) : null;
}

/** Marks rows as in flight right before the request leaves. */
export function markSending(userId: string, clientEventIds: readonly string[], nowMs: number): void {
  requireUser(userId);
  if (clientEventIds.length === 0) return;
  getDatabase().runSync(
    `UPDATE outbox_events SET status = 'SENDING', last_attempt_at_ms = ?
     WHERE user_id = ? AND client_event_id IN (${placeholders(clientEventIds.length)})
       AND status IN ('SAVED','SENDING','FAILED')`,
    [nowMs, userId, ...clientEventIds],
  );
}

export interface AppliedResults {
  synced: number;
  rejected: number;
  needsReview: number;
}

/**
 * Stores the server's per-event verdicts. ACCEPTED and DUPLICATE (a replay after a lost reply) both
 * mean the server has the event. Coordinates are dropped once the server has them.
 */
export function applyResults(userId: string, results: readonly SyncResult[], nowMs: number): AppliedResults {
  requireUser(userId);
  const db = getDatabase();
  const applied: AppliedResults = { synced: 0, rejected: 0, needsReview: 0 };
  db.withTransactionSync(() => {
    for (const result of results) {
      const status: OutboxStatus =
        result.status === 'REJECTED'
          ? 'REJECTED'
          : result.status === 'NEEDS_REVIEW'
            ? 'NEEDS_REVIEW'
            : 'SYNCED';
      const row = db.getFirstSync<{ location_json: string | null }>(
        'SELECT location_json FROM outbox_events WHERE user_id = ? AND client_event_id = ?',
        [userId, result.clientEventId],
      );
      if (!row) continue;
      const { changes } = db.runSync(
        `UPDATE outbox_events
         SET status = ?, result_code = ?, server_event_id = ?, synced_at_ms = ?, next_attempt_at_ms = NULL,
             error_reference = NULL, location_json = ?
         WHERE user_id = ? AND client_event_id = ?`,
        [
          status,
          result.code ?? null,
          result.eventId ?? null,
          nowMs,
          withoutCoordinates(row.location_json),
          userId,
          result.clientEventId,
        ],
      );
      if (changes === 0) continue;
      if (status === 'SYNCED') applied.synced += 1;
      else if (status === 'REJECTED') applied.rejected += 1;
      else applied.needsReview += 1;
    }
  });
  return applied;
}

/** A verdict the server reports for an event it already has (after a supervisor's review). */
export interface ReviewVerdict {
  clientEventId: string;
  status: 'ACCEPTED' | 'DUPLICATE' | 'REJECTED' | 'NEEDS_REVIEW';
  code?: string;
}

const REVIEW_STATUSES: readonly ReviewVerdict['status'][] = [
  'ACCEPTED',
  'DUPLICATE',
  'REJECTED',
  'NEEDS_REVIEW',
];

/**
 * Reads the answer of `POST /me/attendance/events/status`: a list of `{ clientEventId, status, code? }`
 * (also accepted wrapped as `{ results }`). Entries that do not look like that are left out.
 */
export function parseReviewVerdicts(data: unknown): ReviewVerdict[] {
  const list = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null && Array.isArray((data as { results?: unknown }).results)
      ? (data as { results: unknown[] }).results
      : [];
  const verdicts: ReviewVerdict[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue;
    const { clientEventId, status, code } = item as Record<string, unknown>;
    if (typeof clientEventId !== 'string') continue;
    const known = REVIEW_STATUSES.find((value) => value === status);
    if (!known) continue;
    verdicts.push({ clientEventId, status: known, ...(typeof code === 'string' ? { code } : {}) });
  }
  return verdicts;
}

/** IDs of this user's events the server is still reviewing (status NEEDS_REVIEW). */
export function inReviewEventIds(userId: string): string[] {
  return listEvents(userId, { statuses: ['NEEDS_REVIEW'] }).map((event) => event.clientEventId);
}

/**
 * A supervisor resolved events that were in review: accepted ones become SYNCED, rejected ones
 * REJECTED with the server's code. Only rows still in review change; returns how many did.
 */
export function applyReviewVerdicts(userId: string, verdicts: readonly ReviewVerdict[]): number {
  requireUser(userId);
  const db = getDatabase();
  let changed = 0;
  db.withTransactionSync(() => {
    for (const verdict of verdicts) {
      if (verdict.status === 'NEEDS_REVIEW') continue;
      const status: OutboxStatus = verdict.status === 'REJECTED' ? 'REJECTED' : 'SYNCED';
      const { changes } = db.runSync(
        `UPDATE outbox_events SET status = ?, result_code = ?
         WHERE user_id = ? AND client_event_id = ? AND status = 'NEEDS_REVIEW'`,
        [status, verdict.code ?? null, userId, verdict.clientEventId],
      );
      changed += changes;
    }
  });
  return changed;
}

/**
 * A send failed (no connection, timeout, server error). Rows go back to SAVED with a backoff, or to
 * FAILED once they have been tried `maxAttempts` times. Nothing is deleted.
 */
export function recordFailedAttempt(
  userId: string,
  clientEventIds: readonly string[],
  options: {
    nowMs: number;
    maxAttempts: number;
    retryDelayMs: (attempts: number) => number;
    reference?: string;
  },
): void {
  requireUser(userId);
  if (clientEventIds.length === 0) return;
  const db = getDatabase();
  db.withTransactionSync(() => {
    for (const id of clientEventIds) {
      const row = db.getFirstSync<{ attempts: number }>(
        'SELECT attempts FROM outbox_events WHERE user_id = ? AND client_event_id = ?',
        [userId, id],
      );
      if (!row) continue;
      const attempts = row.attempts + 1;
      const failed = attempts >= options.maxAttempts;
      db.runSync(
        `UPDATE outbox_events SET status = ?, attempts = ?, next_attempt_at_ms = ?, error_reference = ?
         WHERE user_id = ? AND client_event_id = ? AND status IN ('SAVED','SENDING','FAILED')`,
        [
          failed ? 'FAILED' : 'SAVED',
          attempts,
          failed ? null : options.nowMs + options.retryDelayMs(attempts),
          options.reference ?? null,
          userId,
          id,
        ],
      );
    }
  });
}

/** A send that never got an answer before the app stopped: the server deduplicates, so resend. */
export function recoverInterruptedSends(userId: string): number {
  requireUser(userId);
  return getDatabase().runSync(
    `UPDATE outbox_events SET status = 'SAVED' WHERE user_id = ? AND status = 'SENDING'`,
    [userId],
  ).changes;
}

/** "Try again": failed rows get a fresh set of attempts. */
export function resetFailed(userId: string): number {
  requireUser(userId);
  return getDatabase().runSync(
    `UPDATE outbox_events SET status = 'SAVED', attempts = 0, next_attempt_at_ms = NULL
     WHERE user_id = ? AND status = 'FAILED'`,
    [userId],
  ).changes;
}

/** Adds the reverse-geocoded address while the row is still waiting to be sent. */
export function attachAddress(userId: string, clientEventId: string, address: string): boolean {
  requireUser(userId);
  const db = getDatabase();
  const row = db.getFirstSync<{ location_json: string | null }>(
    `SELECT location_json FROM outbox_events WHERE user_id = ? AND client_event_id = ? AND status = 'SAVED'`,
    [userId, clientEventId],
  );
  const location = parseLocation(row?.location_json ?? null);
  if (!location || location.status !== 'CAPTURED') return false;
  return (
    db.runSync(
      `UPDATE outbox_events SET location_json = ? WHERE user_id = ? AND client_event_id = ? AND status = 'SAVED'`,
      [JSON.stringify({ ...location, address }), userId, clientEventId],
    ).changes > 0
  );
}

const SYNCED_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const VERDICT_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** Drops old acknowledged rows; unsent rows are never pruned. */
export function pruneAcknowledged(userId: string, nowMs: number): void {
  requireUser(userId);
  getDatabase().runSync(
    `DELETE FROM outbox_events WHERE user_id = ? AND (
       (status = 'SYNCED' AND occurred_at_ms < ?) OR
       (status IN ('REJECTED','NEEDS_REVIEW') AND occurred_at_ms < ?))`,
    [userId, nowMs - SYNCED_KEEP_MS, nowMs - VERDICT_KEEP_MS],
  );
}

/** The wire format of an outbox row (`AttendanceEventInput`); optional fields are absent, not null. */
export function toEventInput(event: OutboxEvent): AttendanceEventInput {
  return {
    clientEventId: event.clientEventId,
    type: event.type,
    occurredAt: event.occurredAt,
    timeZone: event.timeZone,
    ...(event.jobSiteId ? { jobSiteId: event.jobSiteId } : {}),
    ...(event.location ? { location: event.location } : {}),
    ...(event.voidsClientEventId ? { voidsClientEventId: event.voidsClientEventId } : {}),
  };
}
