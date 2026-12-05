import type { components } from '@/api';

type Schemas = components['schemas'];

export type AppNotification = Schemas['NotificationResponse'];
export type NotificationTarget = Schemas['NotificationTarget'];
export type NotificationType = AppNotification['type'];
export type NotificationPage = Schemas['PageResponseNotificationResponse'];
export type Announcement = Schemas['AnnouncementResponse'];

export const TARGET_SCREENS: readonly NotificationTarget['screen'][] = [
  'LEAVE_REQUEST',
  'TIME_CORRECTION',
  'DAY',
  'HOME',
  'ANNOUNCEMENT',
  'BRIEFING',
  'QUALIFICATIONS',
];
