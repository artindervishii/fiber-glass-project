import type common from './messages/en/common.json';
import type errors from './messages/en/errors.json';
import type auth from './messages/en/auth.json';
import type shell from './messages/en/shell.json';
import type alerts from './messages/en/alerts.json';
import type dashboard from './messages/en/dashboard.json';
import type employees from './messages/en/employees.json';
import type teams from './messages/en/teams.json';
import type attendance from './messages/en/attendance.json';
import type hours from './messages/en/hours.json';
import type corrections from './messages/en/corrections.json';
import type leave from './messages/en/leave.json';
import type leaveCalendar from './messages/en/leaveCalendar.json';
import type projects from './messages/en/projects.json';
import type siteReports from './messages/en/siteReports.json';
import type notifications from './messages/en/notifications.json';
import type reports from './messages/en/reports.json';
import type audit from './messages/en/audit.json';
import type settings from './messages/en/settings.json';
import type qualifications from './messages/en/qualifications.json';
import type briefings from './messages/en/briefings.json';

/** Message shape, taken from the English files (the reference language). */
export interface Messages {
  common: typeof common;
  errors: typeof errors;
  auth: typeof auth;
  shell: typeof shell;
  alerts: typeof alerts;
  dashboard: typeof dashboard;
  employees: typeof employees;
  teams: typeof teams;
  attendance: typeof attendance;
  hours: typeof hours;
  corrections: typeof corrections;
  leave: typeof leave;
  leaveCalendar: typeof leaveCalendar;
  projects: typeof projects;
  siteReports: typeof siteReports;
  notifications: typeof notifications;
  reports: typeof reports;
  audit: typeof audit;
  settings: typeof settings;
  qualifications: typeof qualifications;
  briefings: typeof briefings;
}
