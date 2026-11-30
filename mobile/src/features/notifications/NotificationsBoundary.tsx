import type { ReactNode } from 'react';

import { useCertificateQueueRunner } from '@/features/leave/certificates/hooks';

import { configureForegroundPresentation } from './push';
import { usePushRegistration, usePushResponses, useRefreshOnNewNotifications } from './usePushHandling';

configureForegroundPresentation();

/**
 * Mounted once in the root layout: push registration and taps on pushes (cold and warm start), the
 * unread count on arriving pushes, and the background queue that sends sick-leave certificates.
 * Renders its children unchanged.
 */
export function NotificationsBoundary({ children }: { children: ReactNode }) {
  usePushRegistration();
  usePushResponses();
  useRefreshOnNewNotifications();
  useCertificateQueueRunner();
  return <>{children}</>;
}
