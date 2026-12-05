import type { Route } from 'next';
import type { StatusTone } from '@/components/feedback/StatusBadge';
import { recordRoutes } from '@/lib/routes/records';
import type { AuditEvent } from './api';

/** Record types the backend writes to the audit trail, for the Record type filter. */
export const ENTITY_TYPES = [
  'EMPLOYEE',
  'USER',
  'TEAM',
  'EMPLOYEE_ASSIGNMENT',
  'ROLE',
  'WORK_SESSION',
  'ATTENDANCE_EVENT',
  'ATTENDANCE_MAP',
  'TIME_CORRECTION',
  'WEEK_REVIEW',
  'LEAVE_REQUEST',
  'LEAVE_BALANCE',
  'LEAVE_BALANCE_ADJUSTMENT',
  'DOCUMENT',
  'PROJECT',
  'PROJECT_TEAM_ASSIGNMENT',
  'JOB_SITE',
  'WORK_SCHEDULE',
  'PUBLIC_HOLIDAY',
  'COMPANY_SETTINGS',
  'ANNOUNCEMENT',
  'REPORT',
  'REPORT_EXPORT',
  'REPORT_SCHEDULE',
  'QUALIFICATION',
  'QUALIFICATION_TYPE',
  'BRIEFING',
  'BRIEFING_ATTACHMENT',
  'SITE_REPORT',
] as const;

/** Looks at sensitive data, and changes to who may do what: shown in red like removals and refusals. */
const SENSITIVE = new Set([
  'DOCUMENT_VIEWED',
  'DOCUMENT_ACCESS_DENIED',
  'EMPLOYEE_DOCUMENTS_LISTED',
  'ATTENDANCE_MAP_VIEWED',
  'ROLE_CREATED',
  'ROLE_UPDATED',
  'ROLE_DELETED',
  'ROLES_ASSIGNED',
  'MFA_DISABLED',
  'MFA_RESET',
  'PASSWORD_RESET',
]);

/* Endings of action codes by kind of change. */
const REMOVALS = /_(DELETED|DEACTIVATED|REJECTED|REVOKED|REMOVED)$/;
const APPROVALS = /_(APPROVED|ACTIVATED|ACCEPTED|COMPLETED|RESOLVED|ENABLED|CONFIRMED)$/;
const CORRECTIONS = /_(CORRECTED|ADJUSTED|REOPENED|CANCELLED|CLARIFICATION_REQUESTED)$/;
const ADDITIONS =
  /_(CREATED|SENT|PUBLISHED|REQUESTED|SUBMITTED|UPLOADED|ATTACHED|ASSIGNED|ADDED|REMINDED|DUPLICATED)$/;

/** Colour of an action's badge, from what kind of change it is (as drawn: approvals green, corrections amber…). */
export function actionTone(action: string): StatusTone {
  if (SENSITIVE.has(action) || REMOVALS.test(action)) return 'danger';
  if (APPROVALS.test(action)) return 'success';
  if (CORRECTIONS.test(action) || action === 'LEAVE_BALANCE_UPDATED') return 'warning';
  if (ADDITIONS.test(action)) return 'info';
  return 'neutral';
}

type Details = NonNullable<AuditEvent['details']>;
type Values = Record<string, unknown>;

/** Fields of a work session in reading order; others follow as recorded. */
const FIELD_ORDER = ['date', 'startAt', 'endAt', 'breakMinutes'];

function fieldRank(field: string): number {
  const index = FIELD_ORDER.indexOf(field);
  return index < 0 ? FIELD_ORDER.length : index;
}

export function isValues(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface ChangedField {
  field: string;
  before: unknown;
  after: unknown;
  changed: boolean;
}

/**
 * The change an entry recorded as `before` and `after` values (e.g. a corrected work session), field by field.
 * Undefined when the entry has no such pair; other details are shown as recorded.
 */
export function changeOf(details: Details | undefined): ChangedField[] | undefined {
  const before = details?.before;
  const after = details?.after;
  if (!isValues(before) || !isValues(after)) return undefined;
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort(
    (a, b) => fieldRank(a) - fieldRank(b),
  );
  return fields.map((field) => ({
    field,
    before: before[field],
    after: after[field],
    changed: !same(before[field], after[field]),
  }));
}

/** Details other than the before/after pair, in the order the backend wrote them. */
export function otherDetails(details: Details | undefined): [string, unknown][] {
  if (!details) return [];
  const paired = changeOf(details) !== undefined;
  return Object.entries(details).filter(([key]) => !(paired && (key === 'before' || key === 'after')));
}

/** A short name of the record from its details ("L-2026-0004", "FG-2075", a schedule's name), when recorded. */
export function recordLabel(details: Details | undefined): string | undefined {
  for (const key of ['requestNumber', 'employeeNumber', 'name', 'title']) {
    const value = details?.[key];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

/** The page of the record an entry is about, when the dashboard has one. */
export function recordHref(
  entry: Pick<AuditEvent, 'entityType' | 'entityId' | 'subjectEmployeeId'>,
): Route | undefined {
  const { entityType, entityId, subjectEmployeeId } = entry;
  if (entityId) {
    switch (entityType) {
      case 'EMPLOYEE':
        return recordRoutes.employee(entityId);
      case 'TEAM':
        return recordRoutes.team(entityId);
      case 'PROJECT':
        return recordRoutes.project(entityId);
      case 'JOB_SITE':
        return recordRoutes.jobSite(entityId);
      case 'LEAVE_REQUEST':
        return recordRoutes.leaveRequest(entityId);
      case 'TIME_CORRECTION':
        return recordRoutes.timeCorrection(entityId);
      case 'ATTENDANCE_EVENT':
        return recordRoutes.attendanceEvent(entityId);
      case 'QUALIFICATION':
        // A record opens on its employee's Qualifications tab (a deleted one just opens the tab).
        return subjectEmployeeId
          ? recordRoutes.qualification(subjectEmployeeId, entityId)
          : recordRoutes.qualifications();
      case 'BRIEFING':
        return recordRoutes.briefing(entityId);
      case 'SITE_REPORT':
        return recordRoutes.siteReport(entityId);
    }
  }
  switch (entityType) {
    case 'COMPANY_SETTINGS':
      return recordRoutes.settings('company');
    case 'WORK_SCHEDULE':
      return recordRoutes.settings('working-time');
    case 'PUBLIC_HOLIDAY':
      return recordRoutes.settings('leave');
    case 'ROLE':
      return recordRoutes.settings('roles');
    case 'REPORT_EXPORT':
      return recordRoutes.exportHistory();
    // An export of qualifications is about no single record.
    case 'QUALIFICATION':
      return recordRoutes.qualifications();
    // Types have no page of their own; the attachment of a briefing (BRIEFING_ATTACHMENT) has no link.
    case 'QUALIFICATION_TYPE':
      return recordRoutes.qualificationTypes();
  }
  return subjectEmployeeId ? recordRoutes.employee(subjectEmployeeId) : undefined;
}

/** "LEAVE_REQUEST_APPROVED" → "Leave request approved", for codes the translations do not know yet. */
export function humanizeCode(code: string): string {
  const words = code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
