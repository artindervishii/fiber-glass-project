import deAttendance from './locales/de/attendance.json';
import deAuth from './locales/de/auth.json';
import deBriefings from './locales/de/briefings.json';
import deCommon from './locales/de/common.json';
import deCorrections from './locales/de/corrections.json';
import deErrors from './locales/de/errors.json';
import deHours from './locales/de/hours.json';
import deLeave from './locales/de/leave.json';
import deNotifications from './locales/de/notifications.json';
import deProfile from './locales/de/profile.json';
import deQualifications from './locales/de/qualifications.json';
import deSiteReports from './locales/de/siteReports.json';
import deSync from './locales/de/sync.json';
import enAttendance from './locales/en/attendance.json';
import enAuth from './locales/en/auth.json';
import enBriefings from './locales/en/briefings.json';
import enCommon from './locales/en/common.json';
import enCorrections from './locales/en/corrections.json';
import enErrors from './locales/en/errors.json';
import enHours from './locales/en/hours.json';
import enLeave from './locales/en/leave.json';
import enNotifications from './locales/en/notifications.json';
import enProfile from './locales/en/profile.json';
import enQualifications from './locales/en/qualifications.json';
import enSiteReports from './locales/en/siteReports.json';
import enSync from './locales/en/sync.json';
import sqAttendance from './locales/sq/attendance.json';
import sqAuth from './locales/sq/auth.json';
import sqBriefings from './locales/sq/briefings.json';
import sqCommon from './locales/sq/common.json';
import sqCorrections from './locales/sq/corrections.json';
import sqErrors from './locales/sq/errors.json';
import sqHours from './locales/sq/hours.json';
import sqLeave from './locales/sq/leave.json';
import sqNotifications from './locales/sq/notifications.json';
import sqProfile from './locales/sq/profile.json';
import sqQualifications from './locales/sq/qualifications.json';
import sqSiteReports from './locales/sq/siteReports.json';
import sqSync from './locales/sq/sync.json';

export const LANGUAGES = ['en', 'de', 'sq'] as const;
export type Language = (typeof LANGUAGES)[number];

export const NAMESPACES = [
  'common',
  'auth',
  'profile',
  'errors',
  'attendance',
  'sync',
  'hours',
  'corrections',
  'leave',
  'notifications',
  'qualifications',
  'briefings',
  'siteReports',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

export const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    profile: enProfile,
    errors: enErrors,
    attendance: enAttendance,
    sync: enSync,
    hours: enHours,
    corrections: enCorrections,
    leave: enLeave,
    notifications: enNotifications,
    qualifications: enQualifications,
    briefings: enBriefings,
    siteReports: enSiteReports,
  },
  de: {
    common: deCommon,
    auth: deAuth,
    profile: deProfile,
    errors: deErrors,
    attendance: deAttendance,
    sync: deSync,
    hours: deHours,
    corrections: deCorrections,
    leave: deLeave,
    notifications: deNotifications,
    qualifications: deQualifications,
    briefings: deBriefings,
    siteReports: deSiteReports,
  },
  sq: {
    common: sqCommon,
    auth: sqAuth,
    profile: sqProfile,
    errors: sqErrors,
    attendance: sqAttendance,
    sync: sqSync,
    hours: sqHours,
    corrections: sqCorrections,
    leave: sqLeave,
    notifications: sqNotifications,
    qualifications: sqQualifications,
    briefings: sqBriefings,
    siteReports: sqSiteReports,
  },
} as const;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}
