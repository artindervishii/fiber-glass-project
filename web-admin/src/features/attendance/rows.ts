import type { AttendanceEvent, EmployeeRef, IdName, MapEntry, MapPointData, MemberStatus } from './api';
import { localDateOf } from './time';

export type RowState = 'WORKING' | 'ON_BREAK' | 'FINISHED' | 'NOT_WORKING' | 'MISSING_CLOCK_OUT';

/** One line of the attendance table: an employee today, or one session on an earlier day. */
export interface DayRow {
  id: string;
  employee: EmployeeRef;
  team?: IdName;
  jobSite?: IdName;
  state: RowState;
  clockIn?: string;
  clockOut?: string;
  breakMinutes?: number;
  workedMinutes?: number;
  breakStartedAt?: string;
  start?: MapPointData;
  stop?: MapPointData;
  needsReview: boolean;
  /** Live flags from the backend: BREAK_DUE, OVERTIME, NEAR_LIMIT, LIMIT_CHECK. */
  flags: string[];
  /** A missing clock-out on an earlier day, from the live status. */
  missingFrom?: string;
  /** The date whose session drawer the row opens. */
  date: string;
}

/**
 * Today's rows: every employee from the live status, with today's sessions from the map for times and recorded
 * places. Nothing is added up; the worked and break minutes are the backend's.
 */
export function todayRows(
  statuses: readonly MemberStatus[],
  entries: readonly MapEntry[],
  date: string,
): DayRow[] {
  const byEmployee = new Map<string, MapEntry[]>();
  for (const entry of entries) {
    const list = byEmployee.get(entry.employee.id) ?? [];
    list.push(entry);
    byEmployee.set(entry.employee.id, list);
  }
  return statuses.map((status) => {
    const sessions = (byEmployee.get(status.employee.id) ?? []).toSorted((a, b) =>
      a.start.at.localeCompare(b.start.at),
    );
    const first = sessions[0];
    const last = sessions.at(-1);
    let state: RowState;
    if (status.state === 'WORKING' || status.state === 'ON_BREAK') state = status.state;
    else if (last?.state === 'MISSING_CLOCK_OUT') state = 'MISSING_CLOCK_OUT';
    else if (last) state = 'FINISHED';
    else state = 'NOT_WORKING';
    const missing = status.openIssues.find((issue) => issue.type === 'MISSING_CLOCK_OUT');
    const jobSite = status.jobSite ?? last?.jobSite;
    return {
      id: status.employee.id,
      employee: status.employee,
      team: status.team ?? last?.team,
      jobSite: jobSite ? { id: jobSite.id, name: jobSite.name } : undefined,
      state,
      clockIn: status.sessionStartedAt ?? first?.start.at,
      clockOut: state === 'FINISHED' ? last?.stop?.at : undefined,
      breakMinutes: status.todayBreakMinutes,
      workedMinutes: status.todayWorkedMinutes,
      breakStartedAt: status.currentBreakStartedAt,
      start: last?.start,
      stop: last?.stop,
      needsReview: sessions.some((s) => s.needsReview),
      flags: status.flags,
      missingFrom: missing?.date,
      date,
    };
  });
}

/** An earlier day's rows: one per session, from the map. */
export function sessionRows(entries: readonly MapEntry[]): DayRow[] {
  return entries
    .toSorted(
      (a, b) =>
        a.employee.displayName.localeCompare(b.employee.displayName) || a.start.at.localeCompare(b.start.at),
    )
    .map((entry) => ({
      id: entry.sessionId,
      employee: entry.employee,
      team: entry.team,
      jobSite: entry.jobSite,
      state:
        entry.state === 'ENDED'
          ? 'FINISHED'
          : entry.state === 'MISSING_CLOCK_OUT'
            ? 'MISSING_CLOCK_OUT'
            : entry.state,
      clockIn: entry.start.at,
      clockOut: entry.stop?.at,
      workedMinutes: entry.workedMinutes,
      start: entry.start,
      stop: entry.stop,
      needsReview: entry.needsReview,
      flags: [],
      date: entry.workDate,
    }));
}

export type StateFilter = 'working' | 'notWorking' | 'finished' | 'missing' | 'review';

export function matchesFilter(row: DayRow, filter: StateFilter | undefined): boolean {
  switch (filter) {
    case undefined:
      return true;
    case 'working':
      return row.state === 'WORKING' || row.state === 'ON_BREAK';
    case 'notWorking':
      return row.state === 'NOT_WORKING';
    case 'finished':
      return row.state === 'FINISHED';
    case 'missing':
      return row.state === 'MISSING_CLOCK_OUT' || Boolean(row.missingFrom);
    case 'review':
      return row.needsReview;
  }
}

export function matchesSearch(row: DayRow, search: string): boolean {
  const needle = search.trim().toLocaleLowerCase();
  if (!needle) return true;
  return [
    row.employee.displayName,
    row.employee.employeeNumber,
    row.team?.name ?? '',
    row.jobSite?.name ?? '',
  ].some((text) => text.toLocaleLowerCase().includes(needle));
}

/**
 * The day an event counts toward. A session belongs to the day it started, also when it crosses midnight or the
 * system ends it later, so for anything but a clock-in this is the day of the latest clock-in that opened a
 * session at or before the event. `employeeEvents` are that employee's events, newest first. Undefined when that
 * clock-in is not among them.
 */
export function sessionDayOf(
  event: Pick<AttendanceEvent, 'type' | 'occurredAt' | 'timeZone'>,
  employeeEvents: readonly Pick<AttendanceEvent, 'type' | 'status' | 'occurredAt' | 'timeZone'>[],
): string | undefined {
  if (event.type === 'WORK_START') return localDateOf(event.occurredAt, event.timeZone);
  const at = Date.parse(event.occurredAt);
  const start = employeeEvents.find(
    (candidate) =>
      candidate.type === 'WORK_START' &&
      (candidate.status === 'ACCEPTED' || candidate.status === 'NEEDS_REVIEW') &&
      Date.parse(candidate.occurredAt) <= at,
  );
  return start ? localDateOf(start.occurredAt, start.timeZone) : undefined;
}
