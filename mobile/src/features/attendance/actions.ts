import { dismissStaleWorkReminders } from '@/features/notifications/workReminders';
import { appendEvent, type LocationInput, type OutboxEvent } from '@/offline/outbox';
import { loadOfflineUser, reloadOfflineEvents, useOfflineStore } from '@/offline/store';
import { requestSync } from '@/offline/sync';

import { deriveAttendance, liveTotals, type DerivedAttendance, type JobSiteRef } from './derive';
import { activeReminders } from './flags';
import { hideOngoing, ongoingContent, scheduleReminders, showOngoing } from './notifications';
import { deviceTimeZone, employeeTimeZone } from './timeZone';

/**
 * Every attendance action goes through here: the outbox row is written first (synchronously, to
 * disk), then reminders, the ongoing notification and the sync follow. Works offline and from the
 * notification actions with the app in the background.
 */

function ensureLoaded(userId: string): void {
  if (useOfflineStore.getState().userId !== userId) loadOfflineUser(userId);
}

/** Current state for this user, from the stored snapshot and outbox. */
export function currentAttendance(userId: string, nowMs: number = Date.now()): DerivedAttendance {
  ensureLoaded(userId);
  const { snapshot, events } = useOfflineStore.getState();
  return deriveAttendance({ snapshot, events, nowMs, timeZone: employeeTimeZone() });
}

/**
 * Reschedules reminders, updates the ongoing notification and takes the server's clock-in or clock-out
 * reminder out of the tray once the worker acted on it. Never throws.
 */
export async function refreshLocalNotifications(userId: string, nowMs: number = Date.now()): Promise<void> {
  try {
    const derived = currentAttendance(userId, nowMs);
    void dismissStaleWorkReminders(derived.state !== 'NOT_WORKING');
    const totals = liveTotals(derived, nowMs);
    await scheduleReminders(userId, activeReminders(derived, totals, nowMs), nowMs);
    const content = ongoingContent(derived, totals, employeeTimeZone());
    if (content) await showOngoing(userId, content);
    else await hideOngoing();
  } catch (error) {
    // Notifications are a convenience; the recorded time is already safe in the outbox.
    console.warn('Updating attendance notifications failed', error instanceof Error ? error.name : 'unknown');
  }
}

export interface RecordOptions {
  /** Wait before sending (e.g. let the start's address arrive first). The row is already saved. */
  syncAfter?: Promise<unknown>;
  nowMs?: number;
}

function record(
  userId: string,
  input: Omit<Parameters<typeof appendEvent>[1], 'timeZone' | 'occurredAtMs'>,
  options: RecordOptions,
): OutboxEvent {
  const nowMs = options.nowMs ?? Date.now();
  const event = appendEvent(userId, { ...input, occurredAtMs: nowMs, timeZone: deviceTimeZone() }, nowMs);
  reloadOfflineEvents(userId, nowMs);
  void refreshLocalNotifications(userId, nowMs);
  const send = () => void requestSync('action');
  if (options.syncAfter) options.syncAfter.then(send, send);
  else send();
  return event;
}

export function recordWorkStart(
  userId: string,
  input: { jobSite?: JobSiteRef; location: LocationInput },
  options: RecordOptions = {},
): OutboxEvent | null {
  if (currentAttendance(userId, options.nowMs).state !== 'NOT_WORKING') return null;
  return record(
    userId,
    {
      type: 'WORK_START',
      location: input.location,
      ...(input.jobSite ? { jobSiteId: input.jobSite.id, jobSiteName: input.jobSite.name } : {}),
    },
    options,
  );
}

export function recordBreakStart(userId: string, options: RecordOptions = {}): OutboxEvent | null {
  if (currentAttendance(userId, options.nowMs).state !== 'WORKING') return null;
  return record(userId, { type: 'BREAK_START' }, options);
}

export function recordBreakEnd(userId: string, options: RecordOptions = {}): OutboxEvent | null {
  if (currentAttendance(userId, options.nowMs).state !== 'ON_BREAK') return null;
  return record(userId, { type: 'BREAK_END' }, options);
}

export function recordWorkStop(
  userId: string,
  input: { location: LocationInput },
  options: RecordOptions = {},
): OutboxEvent | null {
  const derived = currentAttendance(userId, options.nowMs);
  if (derived.state === 'NOT_WORKING') return null;
  return record(
    userId,
    {
      type: 'WORK_STOP',
      location: input.location,
      // The job site is sent with the start only; the name here is for the sync screen.
      ...(derived.session?.jobSite?.name ? { jobSiteName: derived.session.jobSite.name } : {}),
    },
    options,
  );
}

/** The 3-second Undo of a start. */
export function recordVoid(
  userId: string,
  startClientEventId: string,
  options: RecordOptions = {},
): OutboxEvent {
  return record(userId, { type: 'VOID', voidsClientEventId: startClientEventId }, options);
}

/** "I'm still working" at the daily limit. */
export function recordLimitConfirmed(userId: string, options: RecordOptions = {}): OutboxEvent | null {
  if (currentAttendance(userId, options.nowMs).state === 'NOT_WORKING') return null;
  return record(userId, { type: 'LIMIT_CONFIRMED' }, options);
}
