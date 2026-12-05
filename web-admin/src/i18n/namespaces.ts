/**
 * Message namespaces, one JSON file per namespace and language in src/i18n/messages/<locale>/.
 * Feature namespaces are registered here up front (empty until the feature fills them), so feature sessions
 * only edit their own files. Keys and placeholders must match across en, de and sq (checked by a test).
 */
export const NAMESPACES = [
  'common',
  'errors',
  'auth',
  'shell',
  'alerts',
  'dashboard',
  'employees',
  'teams',
  'attendance',
  'hours',
  'corrections',
  'leave',
  'leaveCalendar',
  'projects',
  'siteReports',
  'notifications',
  'reports',
  'audit',
  'settings',
  'qualifications',
  'briefings',
] as const;

export type Namespace = (typeof NAMESPACES)[number];
