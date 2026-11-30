import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

import { isApiError, toApiError } from '@/api';
import { useSessionStore } from '@/features/auth';

import type { LeaveDocument, LeaveRequest } from '../types';
import { checkFile, type FileProblem, type PickedFile } from './fileRules';
import { deletePrivateCopy, storePrivateCopy } from './fileStore';
import { attachCertificate, uploadCertificate } from './uploader';

/**
 * Certificate upload queue. Each file is copied into the user's private folder first, so it survives
 * no signal and app restarts, then uploaded and attached to its leave request; the local copy is
 * deleted once the server confirmed both. Entries are stored per user and only read, shown or sent
 * while that user is signed in.
 */

export type EntryStatus = 'queued' | 'uploading' | 'uploaded' | 'failed';

export interface QueueEntry {
  id: string;
  userId: string;
  /** Private copy. */
  uri: string;
  /** Shown to the user only; never logged. */
  name: string;
  mimeType: string;
  sizeBytes: number;
  status: EntryStatus;
  /** Upload attempts since the last manual retry. */
  attempts: number;
  /** Set once the request exists; until then the entry belongs to an unsent form. */
  leaveRequestId?: string;
  /** Set after a successful upload. */
  document?: LeaveDocument;
  /** Server or validation code of the last failure. */
  errorCode?: string;
  createdAt: string;
}

/** Automatic attempts before the entry waits for the user's "Try again". */
export const MAX_AUTO_ATTEMPTS = 3;

/** Failures that another attempt can't fix. */
const PERMANENT_CODES = new Set([
  'DOCUMENT_TOO_LARGE',
  'DOCUMENT_TYPE_NOT_ALLOWED',
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'FORBIDDEN',
]);

const storageKey = (userId: string) => `leave.certificates.${userId}`;

interface QueueState {
  /** Entries per user, loaded on first access. */
  byUser: Record<string, QueueEntry[]>;
  /** Upload progress per entry, 0..1 (not persisted). */
  progress: Record<string, number>;
}

export const useCertificateQueueStore = create<QueueState>(() => ({ byUser: {}, progress: {} }));

function read(userId: string): QueueEntry[] {
  const cached = useCertificateQueueStore.getState().byUser[userId];
  if (cached) return cached;
  let entries: QueueEntry[] = [];
  const raw = Storage.getItemSync(storageKey(userId));
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as QueueEntry[];
      // An upload cut off by closing the app is simply queued again.
      entries = parsed
        .filter((entry) => entry.userId === userId)
        .map((entry) => (entry.status === 'uploading' ? { ...entry, status: 'queued' } : entry));
    } catch (error) {
      console.warn(
        'Certificate queue unreadable; starting empty',
        error instanceof Error ? error.name : 'unknown',
      );
    }
  }
  useCertificateQueueStore.setState((state) => ({ byUser: { ...state.byUser, [userId]: entries } }));
  return entries;
}

function write(userId: string, entries: QueueEntry[]): void {
  useCertificateQueueStore.setState((state) => ({ byUser: { ...state.byUser, [userId]: entries } }));
  if (entries.length === 0) Storage.removeItemSync(storageKey(userId));
  else Storage.setItemSync(storageKey(userId), JSON.stringify(entries));
}

function update(userId: string, id: string, change: Partial<QueueEntry>): void {
  write(
    userId,
    read(userId).map((entry) => (entry.id === id ? { ...entry, ...change } : entry)),
  );
}

function setProgress(id: string, ratio: number | null): void {
  useCertificateQueueStore.setState((state) => {
    const progress = { ...state.progress };
    if (ratio === null) delete progress[id];
    else progress[id] = ratio;
    return { progress };
  });
}

/** Entries of one user (all of them, or those of one request / of the unsent form). */
export function entriesFor(userId: string, filter?: { leaveRequestId?: string | null }): QueueEntry[] {
  const entries = read(userId);
  if (!filter) return entries;
  if (filter.leaveRequestId === null) return entries.filter((entry) => !entry.leaveRequestId);
  return entries.filter((entry) => entry.leaveRequestId === filter.leaveRequestId);
}

/** Files still on this device waiting to be sent (for the logout warning). */
export function unsentCount(userId: string): number {
  return read(userId).filter((entry) => entry.leaveRequestId).length;
}

/** Validates and queues a picked file. Throws the file problem code when the file can't be accepted. */
export async function enqueueCertificate(
  userId: string,
  file: PickedFile,
  leaveRequestId?: string,
): Promise<QueueEntry> {
  const problem: FileProblem | null = checkFile(file);
  if (problem) throw new CertificateFileError(problem);
  const id = randomUUID();
  const uri = await storePrivateCopy(userId, id, file);
  const entry: QueueEntry = {
    id,
    userId,
    uri,
    name: file.name,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    status: 'queued',
    attempts: 0,
    ...(leaveRequestId ? { leaveRequestId } : {}),
    createdAt: new Date().toISOString(),
  };
  write(userId, [...read(userId), entry]);
  return entry;
}

export class CertificateFileError extends Error {
  constructor(readonly code: FileProblem) {
    super(`Certificate file rejected: ${code}`);
    this.name = 'CertificateFileError';
  }
}

/** The form was sent: its files that still need uploading now belong to the new request. */
export function linkToRequest(userId: string, ids: readonly string[], leaveRequestId: string): void {
  write(
    userId,
    read(userId).map((entry) => (ids.includes(entry.id) ? { ...entry, leaveRequestId } : entry)),
  );
}

/** Removes entries and their local copies (user removed the file, left the form, or it is done). */
export function removeEntries(userId: string, ids: readonly string[]): void {
  for (const id of ids) {
    try {
      deletePrivateCopy(userId, id);
    } catch (error) {
      console.warn('Deleting a certificate copy failed', error instanceof Error ? error.name : 'unknown');
    }
    setProgress(id, null);
  }
  write(
    userId,
    read(userId).filter((entry) => !ids.includes(entry.id)),
  );
}

/** Files of a form that was never sent (app closed while it was open) are not kept for long. */
export const STALE_DRAFT_MS = 24 * 60 * 60 * 1000;

export function pruneStaleDrafts(userId: string, now: number = Date.now()): void {
  const stale = read(userId)
    .filter((entry) => !entry.leaveRequestId && now - Date.parse(entry.createdAt) > STALE_DRAFT_MS)
    .map((entry) => entry.id);
  if (stale.length > 0) removeEntries(userId, stale);
}

/** "Try again": a fresh round of attempts for one entry. */
export function retryEntry(userId: string, id: string): void {
  update(userId, id, { status: 'queued', attempts: 0, errorCode: undefined });
}

function isCurrentUser(userId: string): boolean {
  return useSessionStore.getState().user?.id === userId;
}

function shouldProcess(entry: QueueEntry): boolean {
  if (entry.status === 'uploading') return false;
  if (entry.status === 'uploaded' && !entry.leaveRequestId) return false;
  return entry.attempts < MAX_AUTO_ATTEMPTS && !(entry.errorCode && PERMANENT_CODES.has(entry.errorCode));
}

export interface ProcessResult {
  /** Requests that received a certificate (their queries need a refetch). */
  attachedTo: LeaveRequest[];
}

const running = new Map<string, Promise<ProcessResult>>();

/**
 * Uploads and attaches whatever is due for `userId`, one file at a time. Concurrent calls share one run.
 * Stops as soon as another user is signed in.
 */
export function processQueue(userId: string): Promise<ProcessResult> {
  const current = running.get(userId);
  if (current) return current;
  const run = drain(userId).finally(() => running.delete(userId));
  running.set(userId, run);
  return run;
}

async function drain(userId: string): Promise<ProcessResult> {
  const attachedTo: LeaveRequest[] = [];
  for (const candidate of read(userId)) {
    if (!isCurrentUser(userId)) break;
    const entry = read(userId).find((e) => e.id === candidate.id);
    if (!entry || !shouldProcess(entry)) continue;
    let document = entry.document;
    if (!document) {
      update(userId, entry.id, { status: 'uploading' });
      setProgress(entry.id, 0);
      try {
        document = await uploadCertificate(entry, { onProgress: (ratio) => setProgress(entry.id, ratio) });
        update(userId, entry.id, { status: 'uploaded', document, errorCode: undefined });
      } catch (error) {
        const apiError = toApiError(error);
        update(userId, entry.id, {
          status: 'failed',
          attempts: entry.attempts + 1,
          errorCode: apiError.code ?? apiError.kind,
        });
        setProgress(entry.id, null);
        continue;
      }
      setProgress(entry.id, null);
    }
    if (!entry.leaveRequestId || !isCurrentUser(userId)) continue;
    try {
      attachedTo.push(await attachCertificate(entry.leaveRequestId, document.id));
      removeEntries(userId, [entry.id]);
    } catch (error) {
      const code = isApiError(error) ? (error.code ?? error.kind) : 'unknown';
      update(userId, entry.id, { status: 'uploaded', attempts: entry.attempts + 1, errorCode: code });
    }
  }
  return { attachedTo };
}

/** Test helper: forgets the in-memory state (persisted entries stay). */
export function resetQueueMemoryForTests(): void {
  running.clear();
  useCertificateQueueStore.setState({ byUser: {}, progress: {} }, true);
}
