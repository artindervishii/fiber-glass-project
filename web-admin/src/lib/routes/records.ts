import type { Route } from 'next';

/*
 * Links to records that alerts, search and other sections point at. Every link to another section's record goes
 * through here, so a section that moves its pages changes one file.
 */

const path = (value: string) => value as Route;
const id = (value: string) => encodeURIComponent(value);

export const recordRoutes = {
  employee: (employeeId: string) => path(`/employees/${id(employeeId)}`),
  team: (teamId: string) => path(`/teams/${id(teamId)}`),
  project: (projectId: string) => path(`/projects/${id(projectId)}`),
  jobSite: (jobSiteId: string) => path(`/projects/job-sites/${id(jobSiteId)}`),
  leaveRequest: (requestId: string) => path(`/leave/${id(requestId)}`),
  timeCorrection: (correctionId: string) => path(`/time-corrections/${id(correctionId)}`),
  /** The attendance review of one recorded event (needs review, rejected by sync). */
  attendanceEvent: (eventId: string) => path(`/attendance?event=${id(eventId)}`),
  /** An employee's working hours at a day; for a week, its Monday. */
  employeeHours: (employeeId: string, date: string) =>
    path(`/working-hours/${id(employeeId)}?date=${id(date)}`),
  exportHistory: () => path('/reports/exports'),
  systemAlerts: () => path('/notifications/alerts'),
  announcements: () => path('/notifications'),
  newAnnouncement: () => path('/notifications/new'),
  settings: (section: 'company' | 'working-time' | 'leave' | 'location' | 'roles' | 'security') =>
    path(`/settings/${section}`),
  auditEntry: (entryId: string) => path(`/audit-log?entry=${id(entryId)}`),
  /** One qualification record, opened on the employee's Qualifications tab. */
  qualification: (employeeId: string, qualificationId: string) =>
    path(`/employees/${id(employeeId)}/qualifications?record=${id(qualificationId)}`),
  qualifications: () => path('/qualifications'),
  qualificationTypes: () => path('/qualifications/types'),
  briefing: (briefingId: string) => path(`/safety-briefings/${id(briefingId)}`),
  siteReport: (reportId: string) => path(`/site-reports/${id(reportId)}`),
} as const;
