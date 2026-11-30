import type { ParsedAction } from '@/features/attendance/notificationActions';

import type { SyncOutcome } from './syncEngine';

/**
 * What the background tasks do, as plain functions over their dependencies so they can be tested
 * without the OS. The task definitions in `backgroundTasks.ts` pass the real implementations.
 *
 * Android may start this JS runtime for several reasons at once (a button press and the periodic
 * sync, say), and their handlers then run concurrently. Every local step (who is signed in, getting
 * ready, writing to the outbox) goes through one serial queue, so the runs never interleave; the
 * network sync runs outside it, so a press never waits behind a sync. A sync asked for while one is
 * running runs again right after (the sync engine does that), so a new event is never left behind.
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
  /**
   * A Break or Resume press this runtime has received (the one that started it, say), even if its
   * own task never ran. Null when there is none.
   */
  pendingAction: () => ParsedAction | null;
  /** Writes Break / Resume to the outbox (or asks Home for the stop confirmation); once per press. */
  handleAction: (parsed: ParsedAction, userId: string) => Promise<boolean>;
  /** The queue shared by every background run in this runtime. */
  serial: SerialQueue;
}

/** Runs jobs one at a time, in the order they were added. */
export type SerialQueue = <T>(job: () => Promise<T>) => Promise<T>;

export function createSerialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    // A failed job must not stop the ones after it.
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

export type BackgroundSyncResult = 'noUser' | SyncOutcome['kind'];

/**
 * Periodic background sync: only ever for the user signed in on this phone. It first handles a press
 * whose own task never ran (Android started this runtime for both and ran only the sync).
 */
export async function runBackgroundSync(context: BackgroundContext): Promise<BackgroundSyncResult> {
  const userId = await context.serial(async () => {
    const signedIn = await context.readSignedInUserId();
    if (!signedIn) {
      await context.clearNotifications();
      return null;
    }
    await context.prepare(signedIn);
    const pending = context.pendingAction();
    if (pending) await actForUser(pending, signedIn, context);
    return signedIn;
  });
  if (!userId) return 'noUser';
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
  return runParsedAction(parsed, context);
}

/**
 * The press that started this runtime, handled as soon as JS is up, whether or not its task arrives.
 * The same press through its task (or the app's listener) is then recognised and skipped.
 */
export async function runPendingAction(context: BackgroundContext): Promise<ActionResult> {
  const parsed = context.pendingAction();
  if (!parsed) return 'notOurs';
  return runParsedAction(parsed, context);
}

async function runParsedAction(parsed: ParsedAction, context: BackgroundContext): Promise<ActionResult> {
  const local = await context.serial(async (): Promise<{ result: ActionResult; userId?: string }> => {
    const userId = await context.readSignedInUserId();
    if (!userId) {
      await context.clearNotifications();
      return { result: 'noUser' };
    }
    await context.prepare(userId);
    return { result: await actForUser(parsed, userId, context), userId };
  });
  // The OS may end the task as soon as it returns: send the new event before that.
  if (local.result === 'handled' && local.userId) await context.sync(local.userId);
  return local.result;
}

/** Inside the queue, with the runtime prepared for `userId`. */
async function actForUser(
  parsed: ParsedAction,
  userId: string,
  context: BackgroundContext,
): Promise<ActionResult> {
  if (parsed.data.userId !== userId) {
    // Left over from the previous user: show the current user's state instead.
    await context.refreshNotifications(userId);
    return 'otherUser';
  }
  return (await context.handleAction(parsed, userId)) ? 'handled' : 'skipped';
}
