import * as Notifications from 'expo-notifications';

import { readUserValue, writeUserValue } from '@/offline/snapshot';

/**
 * The app explains notifications and asks for them once per user on this device: right after the first
 * sign-in (user decision 2026-12-07), or at the first Start Work if that question was never answered.
 * The key keeps its first name so users who already answered at Start Work are not asked again.
 */
const ASKED_KEY = 'notifications.askedAtFirstStart';

/**
 * True when the app should explain and ask: never answered, not yet allowed, and the system would still
 * show its dialog. Marks the question as asked when there is nothing left to ask.
 */
export async function shouldAskForNotifications(userId: string): Promise<boolean> {
  if (readUserValue(userId, ASKED_KEY)) return false;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted || !permission.canAskAgain) {
    writeUserValue(userId, ASKED_KEY, '1');
    return false;
  }
  return true;
}

export function markNotificationQuestionAnswered(userId: string): void {
  writeUserValue(userId, ASKED_KEY, '1');
}
