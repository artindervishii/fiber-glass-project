import { create } from 'zustand';

import { listEvents, pruneAcknowledged, unsentEvents, type OutboxEvent } from './outbox';
import {
  loadSnapshot,
  readUserValue,
  saveSnapshot,
  writeUserValue,
  type AttendanceStatus,
  type StoredSnapshot,
} from './snapshot';
import type { SyncOutcome } from './syncEngine';

/** How far back the store keeps acknowledged rows in memory (sync screen, limit confirmation). */
const RECENT_MS = 3 * 24 * 60 * 60 * 1000;
const LAST_SYNC_KEY = 'sync.lastSuccessAt';

export interface OfflineState {
  /** The local user whose data is loaded; null when signed out. */
  userId: string | null;
  snapshot: StoredSnapshot | null;
  /** Unsent rows plus recent acknowledged ones, oldest first. */
  events: OutboxEvent[];
  unsentCount: number;
  /** NetInfo says there is a connection (unknown counts as online so we try). */
  online: boolean;
  syncing: boolean;
  lastOutcome: SyncOutcome | null;
  /** Device time of the last sync run that left nothing unsent. */
  lastSyncAtMs: number | null;
  /** Device time when the snapshot in memory was stored (guards against stale GET replies). */
  snapshotStoredAtMs: number;
}

export const useOfflineStore = create<OfflineState>(() => ({
  userId: null,
  snapshot: null,
  events: [],
  unsentCount: 0,
  online: true,
  syncing: false,
  lastOutcome: null,
  lastSyncAtMs: null,
  snapshotStoredAtMs: 0,
}));

function readEvents(userId: string, nowMs: number): OutboxEvent[] {
  const recent = listEvents(userId, { sinceMs: nowMs - RECENT_MS });
  const recentIds = new Set(recent.map((e) => e.clientEventId));
  const olderUnsent = unsentEvents(userId).filter((e) => !recentIds.has(e.clientEventId));
  return [...olderUnsent, ...recent];
}

function countUnsentIn(events: readonly OutboxEvent[]): number {
  return events.filter((e) => e.status === 'SAVED' || e.status === 'SENDING' || e.status === 'FAILED').length;
}

/** Loads (or clears) the data of the signed-in user. Called on sign-in, user switch and sign-out. */
export function loadOfflineUser(userId: string | null, nowMs: number = Date.now()): void {
  if (!userId) {
    useOfflineStore.setState({
      userId: null,
      snapshot: null,
      events: [],
      unsentCount: 0,
      syncing: false,
      lastOutcome: null,
      lastSyncAtMs: null,
      snapshotStoredAtMs: 0,
    });
    return;
  }
  pruneAcknowledged(userId, nowMs);
  const events = readEvents(userId, nowMs);
  const lastSync = readUserValue(userId, LAST_SYNC_KEY);
  const snapshot = loadSnapshot(userId);
  useOfflineStore.setState({
    userId,
    snapshot,
    events,
    unsentCount: countUnsentIn(events),
    lastOutcome: null,
    lastSyncAtMs: lastSync ? Number(lastSync) : null,
    snapshotStoredAtMs: snapshot?.receivedAtMs ?? 0,
  });
}

/** Re-reads the outbox after a write or a sync step (only for the loaded user). */
export function reloadOfflineEvents(userId: string, nowMs: number = Date.now()): void {
  if (useOfflineStore.getState().userId !== userId) return;
  const events = readEvents(userId, nowMs);
  useOfflineStore.setState({ events, unsentCount: countUnsentIn(events) });
}

/**
 * Stores a server snapshot. A reply to a request that started before the snapshot we already hold
 * (e.g. a GET that raced a sync) is dropped so the state never steps back.
 */
export function storeSnapshot(
  userId: string,
  status: AttendanceStatus,
  receivedAtMs: number,
  requestedAtMs: number = receivedAtMs,
): boolean {
  const state = useOfflineStore.getState();
  if (state.userId === userId && requestedAtMs < state.snapshotStoredAtMs) return false;
  const stored = saveSnapshot(userId, status, receivedAtMs);
  if (state.userId === userId) {
    useOfflineStore.setState({ snapshot: stored, snapshotStoredAtMs: receivedAtMs });
  }
  return true;
}

export function recordSyncState(
  userId: string,
  syncing: boolean,
  outcome?: SyncOutcome,
  nowMs = Date.now(),
): void {
  if (useOfflineStore.getState().userId !== userId) return;
  if (syncing) {
    useOfflineStore.setState({ syncing: true });
    return;
  }
  const finishedClean = outcome?.kind === 'done' && countUnsentIn(readEvents(userId, nowMs)) === 0;
  if (finishedClean) writeUserValue(userId, LAST_SYNC_KEY, String(nowMs));
  useOfflineStore.setState((state) => ({
    syncing: false,
    lastOutcome: outcome ?? null,
    lastSyncAtMs: finishedClean ? nowMs : state.lastSyncAtMs,
  }));
}

export function setOnline(online: boolean): void {
  if (useOfflineStore.getState().online !== online) useOfflineStore.setState({ online });
}
