import { BellRing } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { haptics, InlineBanner } from '@/components';

import { usePushPermission } from './usePushPermission';

/**
 * Soft prompt before the system dialog, shown where a notification is clearly useful (after sending a
 * request) and only while the system would still ask. The one question on app open is
 * `NotificationFirstOpenPrompt`; this banner is the way back after "Not now".
 */
export function PushSoftPrompt({ context }: { context: 'leave' | 'correction' | 'centre' }) {
  const { t } = useTranslation('notifications');
  const { status, canAskAgain, request } = usePushPermission();
  if (status !== 'undetermined' || !canAskAgain) return null;
  return (
    <InlineBanner
      tone="info"
      icon={BellRing}
      title={t(`softPrompt.${context}`)}
      body={t('softPrompt.body')}
      action={{
        label: t('softPrompt.action'),
        onPress: () => {
          haptics.light();
          void request();
        },
      }}
      testID="push-soft-prompt"
    />
  );
}
