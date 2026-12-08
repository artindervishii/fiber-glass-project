import type { components } from '@/api/schema';
import { UNSENT_STATUSES, type OutboxEvent } from '@/offline/outbox';
import { clockOffsetMs, type AttendanceStatus, type StoredSnapshot } from '@/offline/snapshot';

export type AttendanceRules = components['schemas']['AttendanceRules'];
export type JobSiteRef = components['schemas']['JobSiteRef'];
export type LocationStatus = components['schemas']['LocationInput']['status'];
export type AttendanceState = AttendanceStatus['state'];

/** All instants below are on the server's clock (epoch ms): device times are shifted by the clock offset. */
export interface DerivedBreak {
  startMs: number;
  endMs?: number;
}

export interface DerivedSession {
  /** Server ID of the session (absent while the start is only on this phone). */
  serverId?: string;
  startMs: number;
  /** Calendar day the session counts toward (the day it started, employee time zone). */
  date: string;
  jobSite?: JobSiteRef;
  startLocationStatus?: LocationStatus;
  breaks: DerivedBreak[];
  /** The start is only on this phone so far. */
  startPending: boolean;
  /** clientEventId of a local start (for the 3-second Undo). */
  startClientEventId?: string;
  /** "I'm still working" was answered for this session. */
  limitConfirmed: boolean;
}

export interface CompletedSession {
  startMs: number;
  endMs: number;
  workedSec: number;
  breakSec: number;
  jobSite?: JobSiteRef;
  stopLocationStatus?: LocationStatus;
  /** Ended on this phone; the stop is not on the server yet. */
  stopPending: boolean;
  stopClientEventId?: string;
}

export interface DerivedAttendance {
  state: AttendanceState;
  session?: DerivedSession;
  /** Work and breaks of today's finished sessions (not the running one), seconds. */
  completedWorkedSec: number;
  completedBreakSec: number;
  /** Server-clock start of the day's first session (the totals day), when known. */
  dayFirstStartMs?: number;
  /** The most recent finished session today, if any. */
  lastCompleted?: CompletedSession;
  /** Rules from the last snapshot; absent before the first one arrives. */
  rules?: AttendanceRules;
  /** Today's target in minutes from the last snapshot (0 on days off). */
  targetMinutes?: number;
  /** Server clock minus device clock. */
  offsetMs: number;
  /** Today in the employee's time zone. */
  today: string;
  /**
   * The day the totals belong to: the open session's start day (also when the start is only on this phone),
   * or the start day of a session this phone stopped after midnight; otherwise today.
   */
  totalsDay: string;
  /** Events on this phone the server has not acknowledged. */
  unsentCount: number;
  /** Missing clock-outs from the snapshot. */
  openIssues: AttendanceStatus['openIssues'];
  suggestedJobSite?: JobSiteRef;
}

const DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

/** `YYYY-MM-DD` of an instant in a time zone. */
export function isoDateInZone(ms: number, timeZone: string): string {
  let formatter = DATE_FORMATTERS.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    DATE_FORMATTERS.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function parseMs(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : ms;
}

/** Work and break seconds of a session at `atMs` (breaks clipped to the session and to `atMs`). */
export function sessionTotals(
  session: { startMs: number; breaks: readonly DerivedBreak[] },
  atMs: number,
): { workedSec: number; breakSec: number } {
  const end = Math.max(session.startMs, atMs);
  let breakMs = 0;
  for (const b of session.breaks) {
    const from = Math.max(b.startMs, session.startMs);
    const to = Math.min(b.endMs ?? end, end);
    if (to > from) breakMs += to - from;
  }
  const totalMs = end - session.startMs;
  return { workedSec: Math.max(0, (totalMs - breakMs) / 1000), breakSec: breakMs / 1000 };
}

/** Breaks under the minimum are discarded (they count as work); the running break always counts. */
function keepBreak(b: DerivedBreak, minBreakSeconds: number): boolean {
  return b.endMs === undefined || (b.endMs - b.startMs) / 1000 >= minBreakSeconds;
}

export interface DeriveInput {
  snapshot: StoredSnapshot | null;
  /** Recent outbox rows of the signed-in user (any status). */
  events: readonly OutboxEvent[];
  /** Device clock now. */
  nowMs: number;
  /** Employee time zone. */
  timeZone: string;
}

/**
 * What Home shows: the last server snapshot with this phone's unacknowledged events applied on top,
 * in `occurredAt` order. Invalid transitions are skipped here exactly as the server would reject them.
 *
 * A session counts toward the day it started, so the totals belong to the work day of the session that
 * reached today: the open session's start day, or the start day of a session stopped on this phone after
 * midnight (the server does not have the stop yet). Otherwise they are today's. The first pass assumes the
 * server's day; when this phone's events say otherwise (a start that is only on this phone and ran past
 * midnight), the events are applied again on top of that day.
 */
export function deriveAttendance(input: DeriveInput): DerivedAttendance {
  const first = replay(input);
  const workDay = workDayOf(first, input.timeZone);
  return workDay === first.derived.totalsDay ? first.derived : replay(input, workDay).derived;
}

interface Replay {
  derived: DerivedAttendance;
  /** The last session this phone stopped (not acknowledged yet): its start day and its end. */
  lastStop?: { date: string; endMs: number };
}

function workDayOf({ derived, lastStop }: Replay, timeZone: string): string {
  if (derived.session) return derived.session.date;
  if (lastStop && isoDateInZone(lastStop.endMs, timeZone) === derived.today) return lastStop.date;
  return derived.today;
}

function replay({ snapshot, events, nowMs, timeZone }: DeriveInput, workDay?: string): Replay {
  const offsetMs = snapshot ? clockOffsetMs(snapshot) : 0;
  const status = snapshot?.status;
  const rules = status?.policy;
  const minBreakSeconds = rules?.minBreakSeconds ?? 0;
  const serverNow = nowMs + offsetMs;
  const today = isoDateInZone(serverNow, timeZone);
  let state: AttendanceState = status?.state ?? 'NOT_WORKING';
  let session: DerivedSession | undefined;
  if (status?.session && state !== 'NOT_WORKING') {
    const startMs = parseMs(status.session.startedAt) ?? serverNow;
    session = {
      serverId: status.session.id,
      startMs,
      date: isoDateInZone(startMs, timeZone),
      ...(status.session.jobSite ? { jobSite: status.session.jobSite } : {}),
      ...(status.session.startLocationStatus
        ? { startLocationStatus: status.session.startLocationStatus }
        : {}),
      breaks: status.session.breaks.map((b) => ({
        startMs: parseMs(b.startedAt) ?? startMs,
        ...(b.endedAt ? { endMs: parseMs(b.endedAt) } : {}),
      })),
      startPending: false,
      limitConfirmed: false,
    };
  } else {
    state = 'NOT_WORKING';
  }

  // The server reports totals for the day an open session started (it may have crossed midnight).
  const totalsDay = workDay ?? session?.date ?? today;
  const snapshotIsToday = status?.today.date === totalsDay;
  let lastStop: Replay['lastStop'];

  // Today's finished work as of the snapshot. `today.workedMinutes` includes the running session up
  // to `serverTime`; take that part out so the live timer is computed from timestamps.
  let completedWorkedSec = 0;
  let completedBreakSec = 0;
  if (status && snapshotIsToday) {
    completedWorkedSec = status.today.workedMinutes * 60;
    completedBreakSec = status.today.breakMinutes * 60;
    if (session && session.date === totalsDay) {
      // The server adds up whole minutes per session (rounded down), so take the running session out
      // the same way; what is left are the earlier sessions' minutes as the server counts them.
      const atSnapshot = sessionTotals(session, snapshot?.serverTimeMs ?? serverNow);
      const wholeMinutes = (sec: number) => Math.floor(sec / 60) * 60;
      completedWorkedSec = Math.max(0, completedWorkedSec - wholeMinutes(atSnapshot.workedSec));
      completedBreakSec = Math.max(0, completedBreakSec - wholeMinutes(atSnapshot.breakSec));
      // No earlier start today means no earlier session, whatever a rounding edge leaves over.
      const firstStartMs = parseMs(status.today.firstStartAt);
      const earlierSession =
        (firstStartMs !== undefined && firstStartMs < session.startMs - 1000) ||
        status.lastCompletedSession !== undefined;
      if (!earlierSession) {
        completedWorkedSec = 0;
        completedBreakSec = 0;
      }
    }
  }

  let dayFirstStartMs = status && snapshotIsToday ? parseMs(status.today.firstStartAt) : undefined;

  let lastCompleted: CompletedSession | undefined;
  const last = status?.lastCompletedSession;
  if (last && snapshotIsToday) {
    const startMs = parseMs(last.startedAt);
    const endMs = parseMs(last.endedAt);
    if (startMs !== undefined && endMs !== undefined && isoDateInZone(startMs, timeZone) === totalsDay) {
      lastCompleted = {
        startMs,
        endMs,
        workedSec: last.workedMinutes * 60,
        breakSec: last.breakMinutes * 60,
        ...(last.jobSite ? { jobSite: last.jobSite } : {}),
        ...(last.stopLocationStatus ? { stopLocationStatus: last.stopLocationStatus } : {}),
        stopPending: false,
      };
    }
  }

  const unsent = events.filter((e) => UNSENT_STATUSES.includes(e.status));
  const voided = new Set(unsent.filter((e) => e.type === 'VOID').map((e) => e.voidsClientEventId));
  const byId = new Map(events.map((e) => [e.clientEventId, e]));
  const toServer = (deviceMs: number) => deviceMs + offsetMs;

  for (const event of unsent) {
    if (voided.has(event.clientEventId)) continue;
    const at = toServer(event.occurredAtMs);
    switch (event.type) {
      case 'WORK_START':
        if (state === 'NOT_WORKING') {
          state = 'WORKING';
          session = {
            startMs: at,
            date: isoDateInZone(at, timeZone),
            ...(event.jobSiteId ? { jobSite: { id: event.jobSiteId, name: event.jobSiteName ?? '' } } : {}),
            ...(event.location ? { startLocationStatus: event.location.status } : {}),
            breaks: [],
            startPending: true,
            startClientEventId: event.clientEventId,
            limitConfirmed: false,
          };
          if (dayFirstStartMs === undefined && session.date === totalsDay) dayFirstStartMs = at;
        }
        break;
      case 'BREAK_START':
        if (state === 'WORKING' && session) {
          state = 'ON_BREAK';
          session.breaks.push({ startMs: at });
        }
        break;
      case 'BREAK_END':
        if (state === 'ON_BREAK' && session) {
          state = 'WORKING';
          const open = session.breaks.findLast((b) => b.endMs === undefined);
          if (open) open.endMs = Math.max(open.startMs, at);
          session.breaks = session.breaks.filter((b) => keepBreak(b, minBreakSeconds));
        }
        break;
      case 'WORK_STOP':
        if (state !== 'NOT_WORKING' && session) {
          const open = session.breaks.findLast((b) => b.endMs === undefined);
          if (open) open.endMs = Math.max(open.startMs, at);
          const kept = { ...session, breaks: session.breaks.filter((b) => keepBreak(b, minBreakSeconds)) };
          const totals = sessionTotals(kept, at);
          lastStop = { date: kept.date, endMs: at };
          // Only the totals day's sessions add up here; an earlier day's work is on that day.
          if (kept.date === totalsDay) {
            completedWorkedSec += totals.workedSec;
            completedBreakSec += totals.breakSec;
            lastCompleted = {
              startMs: kept.startMs,
              endMs: at,
              workedSec: totals.workedSec,
              breakSec: totals.breakSec,
              ...(kept.jobSite ? { jobSite: kept.jobSite } : {}),
              ...(event.location ? { stopLocationStatus: event.location.status } : {}),
              stopPending: true,
              stopClientEventId: event.clientEventId,
            };
          }
          state = 'NOT_WORKING';
          session = undefined;
        }
        break;
      case 'VOID': {
        // Undo of a start the server already has: the session it opened goes away.
        // The server keeps the start's occurredAt as sent, so compare it unshifted.
        const target = event.voidsClientEventId ? byId.get(event.voidsClientEventId) : undefined;
        if (
          target &&
          session &&
          !session.startPending &&
          Math.abs(target.occurredAtMs - session.startMs) < 1000
        ) {
          state = 'NOT_WORKING';
          session = undefined;
        }
        break;
      }
      case 'LIMIT_CONFIRMED':
        break;
    }
  }

  if (session) {
    const startMs = session.startMs;
    const tolerance = Math.abs(offsetMs) + 1000;
    const confirmedLocally = events.some(
      (e) => e.type === 'LIMIT_CONFIRMED' && e.status !== 'REJECTED' && e.occurredAtMs >= startMs - tolerance,
    );
    // The server stops reporting LIMIT_CHECK once someone answered (this phone or another device).
    // Judge by the server's own minutes: it rounds each session down, so it reaches the limit a
    // little later than the exact count here, and a snapshot from that gap is not an answer.
    const confirmedOnServer =
      Boolean(status && rules) &&
      !session.startPending &&
      !status?.flags.includes('LIMIT_CHECK') &&
      snapshotIsToday &&
      (status?.today.workedMinutes ?? 0) >= (rules?.dailyLimitMinutes ?? Infinity);
    session.limitConfirmed = confirmedLocally || confirmedOnServer;
  }

  const derived: DerivedAttendance = {
    state,
    ...(session ? { session } : {}),
    completedWorkedSec,
    completedBreakSec,
    ...(dayFirstStartMs !== undefined ? { dayFirstStartMs } : {}),
    ...(lastCompleted ? { lastCompleted } : {}),
    ...(rules ? { rules } : {}),
    ...(status && snapshotIsToday ? { targetMinutes: status.today.targetMinutes } : {}),
    offsetMs,
    today,
    totalsDay,
    unsentCount: unsent.length,
    openIssues: status?.openIssues ?? [],
    ...(status?.suggestedJobSite ? { suggestedJobSite: status.suggestedJobSite } : {}),
  };
  return { derived, ...(lastStop ? { lastStop } : {}) };
}

export interface LiveTotals {
  /** Server clock now (device clock + offset). */
  serverNowMs: number;
  /**
   * Work of the totals day (`DerivedAttendance.totalsDay`) including the running session, seconds. After
   * midnight that is still the open session's start day, not the calendar day.
   */
  workedTodaySec: number;
  breakTodaySec: number;
  /**
   * Rest for the statutory break rules, as the server counts it: the breaks plus the gaps between
   * the day's sessions (stopping at 12:00 and starting again at 12:30 is a 30-minute break).
   */
  restTodaySec: number;
  /** Running session only. */
  sessionWorkedSec: number;
  sessionBreakSec: number;
  /** Length of the running break, seconds (0 when not on break). */
  currentBreakSec: number;
  currentBreakStartMs?: number;
}

/** Live numbers at the device time `nowMs`, derived from timestamps every time (never counted up). */
export function liveTotals(derived: DerivedAttendance, nowMs: number): LiveTotals {
  const serverNowMs = nowMs + derived.offsetMs;
  const session = derived.session;
  // Everything since the day's first start that was not work is rest (breaks and gaps).
  const rest = (workedSec: number, breakSec: number) =>
    derived.dayFirstStartMs === undefined
      ? breakSec
      : Math.max(breakSec, (serverNowMs - derived.dayFirstStartMs) / 1000 - workedSec);
  if (!session) {
    return {
      serverNowMs,
      workedTodaySec: derived.completedWorkedSec,
      breakTodaySec: derived.completedBreakSec,
      restTodaySec: rest(derived.completedWorkedSec, derived.completedBreakSec),
      sessionWorkedSec: 0,
      sessionBreakSec: 0,
      currentBreakSec: 0,
    };
  }
  const totals = sessionTotals(session, serverNowMs);
  const open =
    derived.state === 'ON_BREAK' ? session.breaks.findLast((b) => b.endMs === undefined) : undefined;
  const countsToday = session.date === derived.totalsDay;
  const workedTodaySec = (countsToday ? derived.completedWorkedSec : 0) + totals.workedSec;
  const breakTodaySec = (countsToday ? derived.completedBreakSec : 0) + totals.breakSec;
  return {
    serverNowMs,
    workedTodaySec,
    breakTodaySec,
    restTodaySec: countsToday ? rest(workedTodaySec, breakTodaySec) : totals.breakSec,
    sessionWorkedSec: totals.workedSec,
    sessionBreakSec: totals.breakSec,
    currentBreakSec: open ? Math.max(0, (serverNowMs - open.startMs) / 1000) : 0,
    ...(open ? { currentBreakStartMs: open.startMs } : {}),
  };
}

/** The day as the hero shows it next to the day's total worked time. */
export interface DaySummary {
  /** The day's first start (server clock). */
  startMs: number;
  /** The last session's end once nothing is running; absent while working or on a break. */
  endMs?: number;
  /** Everything since the first start that was not work: breaks and the gaps between sessions. */
  breakSec: number;
}

/**
 * Start, end and break for the day's total, so the three always add up (end − start − break =
 * worked), with one session or several. Null before anything started today.
 */
export function daySummary(derived: DerivedAttendance, totals: LiveTotals): DaySummary | null {
  const own = derived.session?.startMs ?? derived.lastCompleted?.startMs;
  if (own === undefined) return null;
  const startMs = Math.min(own, derived.dayFirstStartMs ?? own);
  if (derived.session) return { startMs, breakSec: totals.restTodaySec };
  const last = derived.lastCompleted;
  if (!last) return null;
  const spanSec = Math.max(0, (last.endMs - startMs) / 1000);
  return {
    startMs,
    endMs: last.endMs,
    breakSec: Math.max(totals.breakTodaySec, spanSec - totals.workedTodaySec),
  };
}
