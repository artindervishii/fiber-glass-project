import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  AudienceRequest,
  CreateAnnouncement,
} from './api';

/** The limits the backend enforces on an announcement's text. */
export const TITLE_MAX = 120;
export const BODY_MAX = 2000;

export interface ChosenTeam {
  id: string;
  name: string;
}

export interface ChosenEmployee {
  id: string;
  name: string;
  employeeNumber: string;
}

export type Delivery = 'NOW' | 'LATER';

/** The compose form: what the publisher writes and chooses. */
export interface ComposeValues {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  teams: ChosenTeam[];
  employees: ChosenEmployee[];
  priority: AnnouncementPriority;
  delivery: Delivery;
  /** Day and time of a scheduled announcement, in the viewer's time zone. */
  date?: string;
  time: string;
  confirmationRequested: boolean;
}

export const DEFAULT_TIME = '07:00';

/** The backend's default priority: an announcement without one is IMPORTANT. */
export function composeDefaults(): ComposeValues {
  return {
    title: '',
    body: '',
    audience: 'ALL',
    teams: [],
    employees: [],
    priority: 'IMPORTANT',
    delivery: 'NOW',
    time: DEFAULT_TIME,
    confirmationRequested: false,
  };
}

/**
 * The form filled from a stored announcement: to edit a draft or scheduled one, or (`copy`) to write a new one
 * from it, which is sent now unless the publisher schedules it again.
 */
export function composeFrom(announcement: Announcement, timeZone: string, copy = false): ComposeValues {
  const scheduled = !copy && announcement.status === 'SCHEDULED' && announcement.scheduledFor;
  const at = scheduled ? zonedParts(announcement.scheduledFor ?? '', timeZone) : undefined;
  return {
    title: announcement.title,
    body: announcement.body,
    audience: announcement.audience,
    teams: announcement.teams.map((team) => ({ id: team.id, name: team.name })),
    employees: announcement.employees.map((employee) => ({
      id: employee.id,
      name: employee.displayName,
      employeeNumber: employee.employeeNumber,
    })),
    priority: announcement.priority,
    delivery: at ? 'LATER' : 'NOW',
    date: at?.date,
    time: at?.time ?? DEFAULT_TIME,
    confirmationRequested: announcement.confirmationRequested,
  };
}

/** The audience part of a request: only the ids the chosen audience uses. */
export function audienceRequest(
  values: Pick<ComposeValues, 'audience' | 'teams' | 'employees'>,
): AudienceRequest {
  if (values.audience === 'TEAMS') return { audience: 'TEAMS', teamIds: values.teams.map((team) => team.id) };
  if (values.audience === 'EMPLOYEES') {
    return { audience: 'EMPLOYEES', employeeIds: values.employees.map((employee) => employee.id) };
  }
  return { audience: 'ALL' };
}

/**
 * The request body for an action: save as a draft, schedule (with the instant of the chosen day and time) or
 * send now. Empty text is left out, as the API expects for optional fields.
 */
export function announcementBody(
  values: ComposeValues,
  status: AnnouncementStatus,
  timeZone: string,
): CreateAnnouncement {
  const body = values.body.trim();
  return {
    title: values.title.trim(),
    ...(body ? { body } : {}),
    ...audienceRequest(values),
    priority: values.priority,
    status,
    ...(status === 'SCHEDULED' && values.date
      ? { scheduledFor: zonedInstant(values.date, values.time, timeZone) }
      : {}),
    ...(values.confirmationRequested ? { confirmationRequested: true } : {}),
  };
}

/** The action the primary button takes. */
export function primaryStatus(delivery: Delivery): AnnouncementStatus {
  return delivery === 'LATER' ? 'SCHEDULED' : 'SENT';
}

const WALL_PARTS: Intl.DateTimeFormatOptions = {
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
};

function wallClock(instant: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { ...WALL_PARTS, timeZone }).formatToParts(
    new Date(instant),
  );
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
    utc: Date.UTC(
      Number(part('year')),
      Number(part('month')) - 1,
      Number(part('day')),
      Number(part('hour')),
      Number(part('minute')),
    ),
  };
}

/** The day and time an instant shows on a clock in a time zone. */
export function zonedParts(instant: string, timeZone: string): { date: string; time: string } {
  const { date, time } = wallClock(Date.parse(instant), timeZone);
  return { date, time };
}

/**
 * The instant a clock in a time zone shows a day and time: "2026-12-14" "07:00" in Europe/Berlin is
 * "2026-12-14T06:00:00.000Z". A second pass uses the offset at the found instant, for days the clocks change.
 */
export function zonedInstant(date: string, time: string, timeZone: string): string {
  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number);
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const offset = (at: number) => wallClock(at, timeZone).utc - Math.floor(at / 60_000) * 60_000;
  const first = wall - offset(wall);
  return new Date(wall - offset(first)).toISOString();
}

/** A clock time as `HH:mm`. */
export function isClockTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
