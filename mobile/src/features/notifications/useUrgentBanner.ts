import { useRouter } from 'expo-router';

import { useMarkRead, useUnreadUrgent } from './api';
import { urgentBanner } from './presentation';
import { routeForTarget } from './targets';
import type { AppNotification } from './types';

export interface UrgentBanner {
  latest: AppNotification;
  /** Unread Urgent announcements besides `latest` ("+2 more"). */
  more: number;
  /** Opens the latest one and marks it read, which takes it off the banner. */
  open: () => void;
}

/** Home's banner for unread Urgent announcements; null when there are none. */
export function useUrgentBanner(): UrgentBanner | null {
  const router = useRouter();
  const markRead = useMarkRead();
  const banner = urgentBanner(useUnreadUrgent().data);
  if (!banner) return null;
  return {
    ...banner,
    open: () => {
      markRead.mutate(banner.latest.id);
      router.push(routeForTarget(banner.latest.target));
    },
  };
}
