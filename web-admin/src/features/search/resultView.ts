import {
  CalendarDays,
  FolderKanban,
  History,
  type LucideIcon,
  MapPin,
  UserRound,
  UsersRound,
} from 'lucide-react';
import type { Route } from 'next';
import { recordRoutes } from '@/lib/routes/records';
import type { ResultType, SearchResult } from './api';

/** Order of the result groups in the dialog. */
export const RESULT_TYPES: readonly ResultType[] = [
  'EMPLOYEE',
  'TEAM',
  'PROJECT',
  'JOB_SITE',
  'LEAVE_REQUEST',
  'TIME_CORRECTION',
];

export const RESULT_ICONS: Record<ResultType, LucideIcon> = {
  EMPLOYEE: UserRound,
  TEAM: UsersRound,
  PROJECT: FolderKanban,
  JOB_SITE: MapPin,
  LEAVE_REQUEST: CalendarDays,
  TIME_CORRECTION: History,
};

export function resultHref(result: Pick<SearchResult, 'type' | 'id'>): Route {
  switch (result.type) {
    case 'EMPLOYEE':
      return recordRoutes.employee(result.id);
    case 'TEAM':
      return recordRoutes.team(result.id);
    case 'PROJECT':
      return recordRoutes.project(result.id);
    case 'JOB_SITE':
      return recordRoutes.jobSite(result.id);
    case 'LEAVE_REQUEST':
      return recordRoutes.leaveRequest(result.id);
    case 'TIME_CORRECTION':
      return recordRoutes.timeCorrection(result.id);
  }
}
