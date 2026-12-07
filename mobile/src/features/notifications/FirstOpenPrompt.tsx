import { BellRing } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '@/components';
import { useCurrentUser, useSessionStore } from '@/features/auth';

import { markNotificationQuestionAnswered, shouldAskForNotifications } from './askOnce';
import { requestPushPermission } from './push';

/** Lets Home settle after the sign-in fade, so the question never covers an empty screen. */
export const FIRST_OPEN_DELAY_MS = 600;

/**
 * Right after the first sign-in on this device: one short explanation of what notifications bring, then
 * the system dialog on "Turn on". Asked once per user (shared with the first Start Work), and only while
 * the system would still show its dialog. Not while the app is locked or a password change is due.
 */
export function NotificationFirstOpenPrompt() {
  const { t } = useTranslation('notifications');
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const user = useCurrentUser();
  const userId = signedIn ? user?.id : undefined;
  // The user the question is open for: it hides by itself on lock, sign-out or a switch of account.
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const visible = userId !== undefined && askingFor === userId;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    shouldAskForNotifications(userId).then(
      (ask) => {
        if (ask && !cancelled) timer = setTimeout(() => setAskingFor(userId), FIRST_OPEN_DELAY_MS);
      },
      (error: unknown) =>
        console.warn(
          'Reading notification permission failed',
          error instanceof Error ? error.name : 'unknown',
        ),
    );
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [userId]);

  const answer = useCallback(
    async (allow: boolean) => {
      setAskingFor(null);
      if (!userId) return;
      markNotificationQuestionAnswered(userId);
      if (!allow) return;
      try {
        await requestPushPermission(userId);
      } catch (error) {
        console.warn('Asking for notifications failed', error instanceof Error ? error.name : 'unknown');
      }
    },
    [userId],
  );

  return (
    <ConfirmDialog
      visible={visible}
      tone="primary"
      icon={BellRing}
      title={t('firstOpen.title')}
      body={t('firstOpen.body')}
      confirmLabel={t('firstOpen.allow')}
      cancelLabel={t('firstOpen.notNow')}
      onConfirm={() => answer(true)}
      onCancel={() => void answer(false)}
      testID="notification-first-open"
    />
  );
}
