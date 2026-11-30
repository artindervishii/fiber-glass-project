import { isoDateInZone } from '@/features/attendance/derive';
import type { AttendanceEventType, OutboxEvent, OutboxStatus } from '@/offline/outbox';

export type RowStatus = 'waiting' | 'sending' | 'synced' | 'failed' | 'rejected' | 'review';

export interface SyncRow {
  key: string;
  kind: 'event' | 'break' | 'day';
  type?: AttendanceEventType;
  status: RowStatus;
  /** Device time of the event (or the break start). */
  atMs: number;
  /** Break end. */
  endMs?: number;
  /** Calendar day in the employee's zone. */
  date: string;
  jobSiteName?: string;
  /** Start or stop saved without a position (flagged for review). */
  withoutLocation?: boolean;
  resultCode?: string;
  /** Latest server acknowledgement in the row. */
  syncedAtMs?: number;
  /** For a stop: the day its session started (a correction is filed for that day). */
  sessionDate?: string;
}

export interface SyncSections {
  unsent: SyncRow[];
  attention: SyncRow[];
  sent: SyncRow[];
}

const STATUS: Record<OutboxStatus, RowStatus> = {
  SAVED: 'waiting',
  SENDING: 'sending',
  FAILED: 'failed',
  SYNCED: 'synced',
  REJECTED: 'rejected',
  NEEDS_REVIEW: 'review',
};

/** The worse of two statuses within one bucket (a break whose end failed shows Failed). */
const RANK: Record<RowStatus, number> = {
  synced: 0,
  sending: 1,
  waiting: 2,
  failed: 3,
  review: 4,
  rejected: 5,
};

function bucketOf(status: OutboxStatus): keyof SyncSections {
  if (status === 'REJECTED' || status === 'NEEDS_REVIEW') return 'attention';
  if (status === 'SYNCED') return 'sent';
  return 'unsent';
}

function eventRow(event: OutboxEvent, timeZone: string): SyncRow {
  return {
    key: event.clientEventId,
    kind: 'event',
    type: event.type,
    status: STATUS[event.status],
    atMs: event.occurredAtMs,
    date: isoDateInZone(event.occurredAtMs, timeZone),
    ...(event.jobSiteName ? { jobSiteName: event.jobSiteName } : {}),
    ...(event.location && event.location.status !== 'CAPTURED' ? { withoutLocation: true } : {}),
    ...(event.resultCode ? { resultCode: event.resultCode } : {}),
    ...(event.syncedAtMs !== undefined ? { syncedAtMs: event.syncedAtMs } : {}),
  };
}

/**
 * Rows of the Sync status screen (design/screens/offline-sync/sync-*): unsent entries one by one,
 * a break and its end merged into "Break · 09:30 – 09:45", entries the server questioned listed
 * apart, and synced days before today folded into one line each.
 */
export function buildSyncSections(
  events: readonly OutboxEvent[],
  today: string,
  timeZone: string,
): SyncSections {
  const sections: SyncSections = { unsent: [], attention: [], sent: [] };
  const openBreak: Partial<Record<keyof SyncSections, SyncRow>> = {};
  const sorted = [...events].sort((a, b) => a.occurredAtMs - b.occurredAtMs);

  let lastStartDate: string | undefined;
  for (const event of sorted) {
    const bucket = bucketOf(event.status);
    const row = eventRow(event, timeZone);
    if (event.type === 'WORK_START') lastStartDate = row.date;
    if (event.type === 'WORK_STOP') row.sessionDate = lastStartDate ?? row.date;
    if (event.type === 'BREAK_END') {
      const start = openBreak[bucket];
      if (start) {
        start.kind = 'break';
        start.endMs = event.occurredAtMs;
        if (RANK[row.status] > RANK[start.status]) start.status = row.status;
        if (row.syncedAtMs !== undefined) start.syncedAtMs = Math.max(start.syncedAtMs ?? 0, row.syncedAtMs);
        delete openBreak[bucket];
        continue;
      }
    }
    if (event.type === 'BREAK_START') openBreak[bucket] = row;
    sections[bucket].push(row);
  }

  // Synced days before today fold into one row per day, newest first, after today's entries.
  const todays = sections.sent.filter((row) => row.date === today);
  const earlier = new Map<string, SyncRow>();
  for (const row of sections.sent) {
    if (row.date === today) continue;
    const day = earlier.get(row.date);
    const syncedAtMs = Math.max(day?.syncedAtMs ?? 0, row.syncedAtMs ?? 0);
    earlier.set(row.date, {
      key: `day-${row.date}`,
      kind: 'day',
      status: 'synced',
      atMs: day ? Math.min(day.atMs, row.atMs) : row.atMs,
      date: row.date,
      ...(syncedAtMs > 0 ? { syncedAtMs } : {}),
    });
  }
  sections.sent = [...todays, ...[...earlier.values()].sort((a, b) => b.atMs - a.atMs)];
  return sections;
}
