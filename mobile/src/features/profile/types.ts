import type { components } from '@/api/schema';

export type MyProfile = components['schemas']['MeResponse'];
export type NotificationPreferences = components['schemas']['NotificationPreferences'];
export type QuietHours = components['schemas']['QuietHours'];
export type PreferencesRequest = components['schemas']['PreferencesRequest'];
export type WorkDay = MyProfile['contractedWorkDays'][number];

/** The notification topics a user can switch off (everything in NotificationPreferences except quiet hours). */
export type NotificationTopic = Exclude<keyof NotificationPreferences, 'quietHours'>;
