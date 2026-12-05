import {
  Award,
  CalendarDays,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  FileWarning,
  History,
  type LucideIcon,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  TriangleAlert,
} from 'lucide-react';
import type { Route } from 'next';
import { recordRoutes } from '@/lib/routes/records';
import type { Alert } from './api';

export type AlertTone = 'warning' | 'danger' | 'success' | 'accent' | 'neutral';

/**
 * Icons of the notification center: requests and things due soon amber, missing or expired records red, sync grey,
 * exports green.
 */
const LOOKS: Record<Alert['type'], { icon: LucideIcon; tone: AlertTone }> = {
  LEAVE_REQUEST_SUBMITTED: { icon: CalendarDays, tone: 'warning' },
  CORRECTION_SUBMITTED: { icon: History, tone: 'warning' },
  ATTENDANCE_NEEDS_REVIEW: { icon: ScanSearch, tone: 'warning' },
  SYNC_PROBLEM: { icon: RefreshCw, tone: 'neutral' },
  MISSED_CLOCK_OUT: { icon: TriangleAlert, tone: 'danger' },
  WEEK_REOPENED: { icon: RotateCcw, tone: 'accent' },
  REPORT_EXPORT_READY: { icon: CircleCheck, tone: 'success' },
  REPORT_EXPORT_FAILED: { icon: CircleX, tone: 'danger' },
  QUALIFICATION_EXPIRING: { icon: Award, tone: 'warning' },
  QUALIFICATION_EXPIRED: { icon: Award, tone: 'danger' },
  BRIEFING_OVERDUE: { icon: ClipboardCheck, tone: 'warning' },
  SITE_REPORT_ISSUES: { icon: FileWarning, tone: 'warning' },
};

/** The icon's colour per tone: a 16 px icon at text size, without a tile. */
export const toneClasses: Record<AlertTone, string> = {
  warning: 'text-status-warning-text',
  danger: 'text-status-danger-text',
  success: 'text-status-success-text',
  accent: 'text-admin-accent-strong',
  neutral: 'text-admin-text-tertiary',
};

export function alertLook(alert: Pick<Alert, 'type'>) {
  return LOOKS[alert.type];
}

/** Where an alert leads: the record it is about. Undefined when the backend sent too little to link. */
export function alertHref(alert: Pick<Alert, 'target' | 'employee'>): Route | undefined {
  const { target, employee } = alert;
  switch (target.type) {
    case 'LEAVE_REQUEST':
      return target.id ? recordRoutes.leaveRequest(target.id) : undefined;
    case 'TIME_CORRECTION':
      return target.id ? recordRoutes.timeCorrection(target.id) : undefined;
    case 'ATTENDANCE_EVENT':
      return target.id ? recordRoutes.attendanceEvent(target.id) : undefined;
    case 'EMPLOYEE_DAY':
    case 'EMPLOYEE_WEEK':
      return employee && target.date ? recordRoutes.employeeHours(employee.id, target.date) : undefined;
    case 'REPORT_EXPORT':
      return recordRoutes.exportHistory();
    case 'QUALIFICATION':
      if (employee && target.id) return recordRoutes.qualification(employee.id, target.id);
      return recordRoutes.qualifications();
    case 'BRIEFING':
      return target.id ? recordRoutes.briefing(target.id) : undefined;
    case 'SITE_REPORT':
      return target.id ? recordRoutes.siteReport(target.id) : undefined;
  }
}
