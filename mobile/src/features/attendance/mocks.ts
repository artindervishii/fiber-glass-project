/**
 * Dev-only mocks for attendance (EXPO_PUBLIC_API_MOCKS=1) until the attendance backend is on main.
 * They follow the contract: replays answer DUPLICATE, invalid transitions REJECTED with a code, a
 * start or stop without a position NEEDS_REVIEW, and every batch returns the status snapshot.
 * Deleted before release.
 */
import NetInfo from '@react-native-community/netinfo';
import Storage from 'expo-sqlite/kv-store';

import { ApiError } from '@/api/errors';
import { defineMocks, json, problem } from '@/api/mocks';
import type { components } from '@/api/schema';

type Status = components['schemas']['AttendanceStatusResponse'];
type EventInput = components['schemas']['AttendanceEventInput'];
type SyncResult = components['schemas']['AttendanceSyncResult'];
type JobSite = components['schemas']['AssignedJobSiteResponse'];

const TIME_ZONE = 'Europe/Berlin';
/** Shows the drawn "You forgot to stop work" card for yesterday ("Later" hides it on the phone). */
const SHOW_MISSED_CLOCK_OUT = true;
const PROJECT = { id: '7a1c3e10-0000-4000-8000-000000000001', name: 'FTTH Leipzig-Gohlis' };
const SITES: JobSite[] = [
  {
    id: '7a1c3e10-0000-4000-8000-000000000003',
    name: 'FTTH Leipzig-Gohlis · Lot 3',
    address: 'Georg-Schumann-Straße 118',
    postalCode: '04155',
    city: 'Leipzig',
    latitude: 51.3604,
    longitude: 12.3653,
    assignedToday: true,
    project: PROJECT,
  },
  {
    id: '7a1c3e10-0000-4000-8000-000000000004',
    name: 'FTTH Leipzig-Gohlis · Lot 4',
    address: 'Lindenthaler Straße 61',
    postalCode: '04155',
    city: 'Leipzig',
    latitude: 51.3657,
    longitude: 12.3561,
    assignedToday: false,
    project: PROJECT,
  },
  {
    id: '7a1c3e10-0000-4000-8000-000000000005',
    name: 'Depot · Torgauer Straße 231',
    address: 'Torgauer Straße 231',
    postalCode: '04347',
    city: 'Leipzig',
    description: 'yard work and training',
    latitude: 51.3593,
    longitude: 12.4321,
    assignedToday: false,
    project: { id: '7a1c3e10-0000-4000-8000-000000000002', name: 'Depot' },
  },
];

/** The same ArbZG defaults the dev seed uses on the server. */
const POLICY: Status['policy'] = {
  autoStopUnconfirmedAtMidnight: true,
  breakDueAfterMinutes: 360,
  requiredBreakMinutes: 30,
  extendedBreakDueAfterMinutes: 540,
  extendedRequiredBreakMinutes: 45,
  dailyLimitMinutes: 600,
  nearLimitMinutes: 570,
  overtimeAfterMinutes: 480,
  locationRequiredToStart: true,
  minBreakSeconds: 60,
};

interface Session {
  id: string;
  startedAtMs: number;
  jobSite?: { id: string; name: string; address?: string };
  startLocation: 'CAPTURED' | 'UNAVAILABLE' | 'PERMISSION_DENIED';
  breaks: { startMs: number; endMs?: number }[];
  startClientEventId: string;
}

interface Completed extends Omit<Session, 'startClientEventId'> {
  endedAtMs: number;
  stopLocation: 'CAPTURED' | 'UNAVAILABLE' | 'PERMISSION_DENIED';
}

/** The mock "server" keeps its state on the phone so it survives app restarts, like a real backend. */
const STATE_KEY = 'dev.attendanceMockServer';
const restored = JSON.parse(Storage.getItemSync(STATE_KEY) ?? 'null') as {
  seen: [string, SyncResult][];
  open: Session | null;
  completed: Completed[];
} | null;
const seen = new Map<string, SyncResult>(restored?.seen ?? []);
let open: Session | null = restored?.open ?? null;
let completed: Completed[] = restored?.completed ?? [];

function persist(): void {
  Storage.setItemSync(STATE_KEY, JSON.stringify({ seen: [...seen], open, completed }));
}

/** Requests fail like a real network call when the phone has no connection (airplane mode). */
async function requireConnection(): Promise<void> {
  const state = await NetInfo.fetch();
  if (state.isConnected === false || state.isInternetReachable === false) {
    throw new ApiError({ kind: 'network' });
  }
}

function dateInZone(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

function workedMs(session: { startedAtMs: number; breaks: Session['breaks'] }, atMs: number): number {
  const brk = session.breaks.reduce(
    (sum, b) => sum + Math.max(0, Math.min(b.endMs ?? atMs, atMs) - b.startMs),
    0,
  );
  return Math.max(0, atMs - session.startedAtMs - brk);
}

function breakMs(session: { breaks: Session['breaks'] }, atMs: number): number {
  return session.breaks.reduce((sum, b) => sum + Math.max(0, Math.min(b.endMs ?? atMs, atMs) - b.startMs), 0);
}

function id(prefix: number): string {
  const hex = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  return `${hex}-0000-4000-8000-${String(prefix).padStart(12, '0')}`;
}

/** Monday of the current week, then seven days with the drawn week as history. */
function week(nowMs: number, todayWorkedMin: number): Status['week'] {
  const today = new Date(`${dateInZone(nowMs)}T12:00:00Z`);
  const weekday = (today.getUTCDay() + 6) % 7;
  const history = [507, 532, -1, -2];
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today.getTime() + (i - weekday) * 86_400_000).toISOString().slice(0, 10);
    if (i === weekday)
      return { date, kind: 'TODAY' as const, workedMinutes: todayWorkedMin, creditedMinutes: 0 };
    if (i > weekday) return { date, kind: 'FUTURE' as const, workedMinutes: 0, creditedMinutes: 0 };
    const h = history[i] ?? 480;
    if (h === -1) return { date, kind: 'LEAVE' as const, workedMinutes: 0, creditedMinutes: 480 };
    if (h === -2) return { date, kind: 'OPEN' as const, workedMinutes: 0, creditedMinutes: 0 };
    return { date, kind: 'RECORDED' as const, workedMinutes: h, creditedMinutes: 0 };
  });
  const worked = days.reduce((sum, d) => sum + d.workedMinutes, 0);
  const credited = days.reduce((sum, d) => sum + d.creditedMinutes, 0);
  return {
    isoWeek: 48,
    isoYear: 2026,
    targetMinutes: 2400,
    workedMinutes: worked,
    creditedMinutes: credited,
    days,
  };
}

function snapshot(): Status {
  const now = Date.now();
  const today = dateInZone(now);
  const todays = completed.filter((c) => dateInZone(c.startedAtMs) === today);
  let workedTotal = todays.reduce((sum, c) => sum + workedMs(c, c.endedAtMs), 0);
  let breakTotal = todays.reduce((sum, c) => sum + breakMs(c, c.endedAtMs), 0);
  if (open && dateInZone(open.startedAtMs) === today) {
    workedTotal += workedMs(open, now);
    breakTotal += breakMs(open, now);
  }
  const workedMinutes = Math.floor(workedTotal / 60_000);
  const last = completed.at(-1);
  const yesterdayMs = now - 86_400_000;
  const flags: Status['flags'] = [];
  if (open) {
    if (workedMinutes >= POLICY.breakDueAfterMinutes && breakTotal / 60_000 < POLICY.requiredBreakMinutes)
      flags.push('BREAK_DUE');
    if (workedMinutes > POLICY.overtimeAfterMinutes) flags.push('OVERTIME');
    if (workedMinutes >= POLICY.dailyLimitMinutes) flags.push('LIMIT_CHECK');
    else if (workedMinutes >= POLICY.nearLimitMinutes) flags.push('NEAR_LIMIT');
  }
  const currentBreak = open?.breaks.find((b) => b.endMs === undefined);
  return {
    state: open ? (currentBreak ? 'ON_BREAK' : 'WORKING') : 'NOT_WORKING',
    flags,
    serverTime: new Date(now).toISOString(),
    policy: POLICY,
    suggestedJobSite: { id: SITES[0]!.id, name: SITES[0]!.name, address: SITES[0]!.address },
    openIssues: SHOW_MISSED_CLOCK_OUT
      ? [
          {
            type: 'MISSING_CLOCK_OUT',
            date: dateInZone(yesterdayMs),
            sessionId: '7a1c3e10-0000-4000-8000-0000000000aa',
            startedAt: new Date(yesterdayMs - 4 * 3_600_000).toISOString(),
          },
        ]
      : [],
    ...(open
      ? {
          session: {
            id: open.id,
            startedAt: new Date(open.startedAtMs).toISOString(),
            ...(open.jobSite ? { jobSite: open.jobSite } : {}),
            startLocationStatus: open.startLocation,
            breaks: open.breaks.map((b) => ({
              startedAt: new Date(b.startMs).toISOString(),
              ...(b.endMs ? { endedAt: new Date(b.endMs).toISOString() } : {}),
            })),
            ...(currentBreak ? { currentBreakStartedAt: new Date(currentBreak.startMs).toISOString() } : {}),
          },
        }
      : {}),
    ...(last
      ? {
          lastCompletedSession: {
            id: last.id,
            startedAt: new Date(last.startedAtMs).toISOString(),
            endedAt: new Date(last.endedAtMs).toISOString(),
            workedMinutes: Math.floor(workedMs(last, last.endedAtMs) / 60_000),
            breakMinutes: Math.floor(breakMs(last, last.endedAtMs) / 60_000),
            ...(last.jobSite ? { jobSite: last.jobSite } : {}),
            stopLocationStatus: last.stopLocation,
          },
        }
      : {}),
    today: {
      date: today,
      workedMinutes,
      breakMinutes: Math.floor(breakTotal / 60_000),
      targetMinutes: POLICY.overtimeAfterMinutes,
      ...(todays[0] || open
        ? { firstStartAt: new Date((todays[0] ?? open)!.startedAtMs).toISOString() }
        : {}),
    },
    week: week(now, workedMinutes),
  };
}

function apply(event: EventInput): SyncResult {
  const previous = seen.get(event.clientEventId);
  if (previous) return { ...previous, status: 'DUPLICATE' };
  const at = Date.parse(event.occurredAt);
  const reject = (code: SyncResult['code']): SyncResult => ({
    clientEventId: event.clientEventId,
    status: 'REJECTED',
    code,
    eventId: id(9),
  });
  let result: SyncResult = { clientEventId: event.clientEventId, status: 'ACCEPTED', eventId: id(9) };
  const flagged = event.location && event.location.status !== 'CAPTURED';
  switch (event.type) {
    case 'WORK_START': {
      if (open) {
        result = reject('ATTENDANCE_SESSION_ALREADY_OPEN');
        break;
      }
      const site = SITES.find((s) => s.id === event.jobSiteId);
      if (event.jobSiteId && !site) {
        result = reject('ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE');
        break;
      }
      open = {
        id: id(1),
        startedAtMs: at,
        ...(site
          ? { jobSite: { id: site.id, name: site.name, ...(site.address ? { address: site.address } : {}) } }
          : {}),
        startLocation: event.location?.status ?? 'UNAVAILABLE',
        breaks: [],
        startClientEventId: event.clientEventId,
      };
      if (flagged) result = { ...result, status: 'NEEDS_REVIEW' };
      break;
    }
    case 'BREAK_START':
      if (!open || open.breaks.some((b) => b.endMs === undefined))
        result = reject('ATTENDANCE_INVALID_TRANSITION');
      else open.breaks.push({ startMs: at });
      break;
    case 'BREAK_END': {
      const current = open?.breaks.find((b) => b.endMs === undefined);
      if (!open || !current) {
        result = reject('ATTENDANCE_INVALID_TRANSITION');
        break;
      }
      current.endMs = at;
      open.breaks = open.breaks.filter(
        (b) => b.endMs === undefined || b.endMs - b.startMs >= POLICY.minBreakSeconds * 1000,
      );
      break;
    }
    case 'WORK_STOP':
      if (!open) {
        result = reject('ATTENDANCE_INVALID_TRANSITION');
        break;
      }
      for (const b of open.breaks) if (b.endMs === undefined) b.endMs = at;
      completed.push({ ...open, endedAtMs: at, stopLocation: event.location?.status ?? 'UNAVAILABLE' });
      open = null;
      if (flagged) result = { ...result, status: 'NEEDS_REVIEW' };
      break;
    case 'VOID':
      if (open && open.startClientEventId === event.voidsClientEventId) open = null;
      else result = reject('ATTENDANCE_INVALID_TRANSITION');
      break;
    case 'LIMIT_CONFIRMED':
      if (!open) result = reject('ATTENDANCE_INVALID_TRANSITION');
      break;
  }
  seen.set(event.clientEventId, result);
  persist();
  return result;
}

export default defineMocks([
  {
    method: 'GET',
    path: '/api/v1/me/attendance/status',
    handle: async () => {
      await requireConnection();
      return json(200, snapshot());
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/attendance/events/sync',
    delayMs: 600,
    handle: async ({ body }) => {
      await requireConnection();
      const request = body as { deviceId?: string; events?: EventInput[] } | null;
      if (!request?.deviceId || !Array.isArray(request.events)) {
        return problem(400, 'VALIDATION_FAILED', [{ field: 'events', code: 'REQUIRED' }]);
      }
      const results = [...request.events]
        .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
        .map(apply);
      const byId = new Map(results.map((r) => [r.clientEventId, r]));
      return json(200, { results: request.events.map((e) => byId.get(e.clientEventId)), status: snapshot() });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/job-sites',
    handle: async () => {
      await requireConnection();
      return json(200, SITES);
    },
  },
]);

/** Dev helper: start the mock day fresh (used by tests of the mocks only). */
export function resetAttendanceMock(): void {
  seen.clear();
  open = null;
  completed = [];
  persist();
}
