import {
  CalendarDays,
  CircleCheck,
  CircleX,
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

/** Icon tiles of the notification center: requests amber, missing records red, sync grey, exports green. */
const LOOKS: Record<Alert['type'], { icon: LucideIcon; tone: AlertTone }> = {
  LEAVE_REQUEST_SUBMITTED: { icon: CalendarDays, tone: 'warning' },
  CORRECTION_SUBMITTED: { icon: History, tone: 'warning' },
  ATTENDANCE_NEEDS_REVIEW: { icon: ScanSearch, tone: 'warning' },
  SYNC_PROBLEM: { icon: RefreshCw, tone: 'neutral' },
  MISSED_CLOCK_OUT: { icon: TriangleAlert, tone: 'danger' },
  WEEK_REOPENED: { icon: RotateCcw, tone: 'accent' },
  REPORT_EXPORT_READY: { icon: CircleCheck, tone: 'success' },
  REPORT_EXPORT_FAILED: { icon: CircleX, tone: 'danger' },
};

export const toneClasses: Record<AlertTone, string> = {
  warning: 'bg-status-warning-subtle text-status-warning-text',
  danger: 'bg-status-danger-subtle text-status-danger-text',
  success: 'bg-status-success-subtle text-status-success-text',
  accent: 'bg-accent-subtle text-admin-accent-strong',
  neutral: 'bg-status-neutral-subtle text-admin-text-secondary',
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
  }
}
