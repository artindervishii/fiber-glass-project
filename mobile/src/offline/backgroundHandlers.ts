import type { ParsedAction } from '@/features/attendance/notificationActions';

import type { SyncOutcome } from './syncEngine';

/**
 * What the background tasks do, as plain functions over their dependencies so they can be tested
 * without the OS. The task definitions in `backgroundTasks.ts` pass the real implementations.
 */
export interface BackgroundContext {
  /** The signed-in user per secure storage (refresh token and cached user), or null. */
  readSignedInUserId: () => Promise<string | null>;
  /** Makes this JS runtime ready to act for that user: texts, API auth, network state, outbox. */
  prepare: (userId: string) => Promise<void>;
  /** Sends that user's unsent events. */
  sync: (userId: string) => Promise<SyncOutcome>;
  /** Removes the ongoing notification and the scheduled reminders. */
  clearNotifications: () => Promise<void>;
  /** Re-posts the ongoing notification and reminders for that user's current state. */
  refreshNotifications: (userId: string) => Promise<void>;
  parseAction: (payload: unknown) => ParsedAction | null;
  /** Writes Break / Resume to the outbox (or asks Home for the stop confirmation). */
  handleAction: (parsed: ParsedAction, userId: string) => Promise<boolean>;
}

export type BackgroundSyncResult = 'noUser' | SyncOutcome['kind'];

/** Periodic background sync: only ever for the user signed in on this phone. */
export async function runBackgroundSync(context: BackgroundContext): Promise<BackgroundSyncResult> {
  const userId = await context.readSignedInUserId();
  if (!userId) {
    await context.clearNotifications();
    return 'noUser';
  }
  await context.prepare(userId);
  const outcome = await context.sync(userId);
  return outcome.kind;
}

export type ActionResult = 'notOurs' | 'noUser' | 'otherUser' | 'handled' | 'skipped';

/**
 * A button on the ongoing notification pressed while the app was in the background or not running.
 * A notification left from a user who is no longer signed in does nothing to anyone's records.
 */
export async function runNotificationAction(
  payload: unknown,
  context: BackgroundContext,
): Promise<ActionResult> {
  const parsed = context.parseAction(payload);
  if (!parsed) return 'notOurs';
  const userId = await context.readSignedInUserId();
  if (!userId) {
    await context.clearNotifications();
    return 'noUser';
  }
  await context.prepare(userId);
  if (parsed.data.userId !== userId) {
    // Left over from the previous user: show the current user's state instead.
    await context.refreshNotifications(userId);
    return 'otherUser';
  }
  const handled = await context.handleAction(parsed, userId);
  if (!handled) return 'skipped';
  // The OS may end the task as soon as it returns: send the new event before that.
  await context.sync(userId);
  return 'handled';
}
