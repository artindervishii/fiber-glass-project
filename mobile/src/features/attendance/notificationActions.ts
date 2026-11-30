import { create } from 'zustand';

import { readUserValue, writeUserValue } from '@/offline/snapshot';

import { recordBreakEnd, recordBreakStart, refreshLocalNotifications } from './actions';
import {
  ACTION_BREAK,
  ACTION_RESUME,
  ACTION_STOP,
  isAttendanceNotification,
  type AttendanceNotificationData,
} from './notifications';

/**
 * Break / Resume / Stop pressed on the ongoing notification. Break and Resume write to the outbox
 * exactly like the buttons on Home; Stop opens the app, where Home asks for confirmation as drawn.
 */

export interface ParsedAction {
  actionIdentifier: string;
  /** Unique per delivered notification + button, so a press is handled once. */
  key: string;
  data: AttendanceNotificationData;
}

type Loose = Record<string, unknown> | undefined;

function asObject(value: unknown): Loose {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined;
}

function contentData(content: Loose): unknown {
  if (!content) return undefined;
  if (asObject(content.data)) return content.data;
  if (typeof content.dataString === 'string') {
    try {
      return JSON.parse(content.dataString) as unknown;
    } catch (error) {
      console.warn('Notification data is not JSON', error instanceof Error ? error.name : 'unknown');
      return undefined;
    }
  }
  return undefined;
}

/**
 * Reads a notification response from the JS listener (`NotificationResponse`) or from the background
 * task (the native bundle, where local data arrives as `dataString`). Null for anything not ours.
 */
export function parseAttendanceResponse(raw: unknown): ParsedAction | null {
  const outer = asObject(raw);
  const response = asObject(outer?.actionIdentifier ? outer : outer?.data) ?? outer;
  const actionIdentifier = typeof response?.actionIdentifier === 'string' ? response.actionIdentifier : null;
  const notification = asObject(response?.notification);
  const request = asObject(notification?.request);
  const data = contentData(asObject(request?.content));
  if (!actionIdentifier || !isAttendanceNotification(data)) return null;
  const date = notification?.date;
  const identifier = typeof request?.identifier === 'string' ? request.identifier : 'unknown';
  return { actionIdentifier, key: `${identifier}:${String(date)}:${actionIdentifier}`, data };
}

const HANDLED_KEY = 'notifications.lastHandledAction';

/** Presses that run in the background, without opening the app. */
export const BACKGROUND_ACTIONS: readonly string[] = [ACTION_BREAK, ACTION_RESUME];

const SEEN_LIMIT = 20;
const seenAt = new Map<string, number>();

/**
 * When this JS runtime first saw a press (device clock). A press handled a little later (it waited
 * for the runtime to get ready, or its own task never came) is still recorded at that time.
 */
export function notePress(key: string, nowMs: number = Date.now()): number {
  const known = seenAt.get(key);
  if (known !== undefined) return known;
  seenAt.set(key, nowMs);
  if (seenAt.size > SEEN_LIMIT) {
    const oldest = seenAt.keys().next().value;
    if (oldest !== undefined) seenAt.delete(oldest);
  }
  return nowMs;
}

/** Asks Home to open the stop confirmation (Stop on the notification never stops by itself). */
export const useStopRequest = create<{ requestedAt: number | null }>(() => ({ requestedAt: null }));

/**
 * Handles one press. `currentUserId` is the signed-in user (or the cached one in a background task);
 * a notification left over from another user does nothing.
 */
export async function handleAttendanceAction(
  parsed: ParsedAction,
  currentUserId: string | null,
): Promise<boolean> {
  const { data, actionIdentifier, key } = parsed;
  if (!currentUserId || data.userId !== currentUserId) return false;
  // The same press can arrive twice (background task and the app's listener): handle it once.
  if (readUserValue(currentUserId, HANDLED_KEY) === key) return false;
  writeUserValue(currentUserId, HANDLED_KEY, key);
  const nowMs = notePress(key);
  switch (actionIdentifier) {
    case ACTION_BREAK:
      if (!recordBreakStart(currentUserId, { nowMs })) await refreshLocalNotifications(currentUserId);
      return true;
    case ACTION_RESUME:
      if (!recordBreakEnd(currentUserId, { nowMs })) await refreshLocalNotifications(currentUserId);
      return true;
    case ACTION_STOP:
      useStopRequest.setState({ requestedAt: Date.now() });
      return true;
    default:
      return false;
  }
}
