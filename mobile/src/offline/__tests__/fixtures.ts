import type { AttendanceStatus } from '../snapshot';

/** German ArbZG defaults as the server sends them (test data only; the app never hardcodes them). */
export const RULES: AttendanceStatus['policy'] = {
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

const WEEK_DAYS: AttendanceStatus['week']['days'] = [
  { date: '2026-11-23', kind: 'RECORDED', workedMinutes: 507, creditedMinutes: 0 },
  { date: '2026-11-24', kind: 'RECORDED', workedMinutes: 532, creditedMinutes: 0 },
  { date: '2026-11-25', kind: 'LEAVE', workedMinutes: 0, creditedMinutes: 480 },
  { date: '2026-11-26', kind: 'OPEN', workedMinutes: 0, creditedMinutes: 0 },
  { date: '2026-11-27', kind: 'TODAY', workedMinutes: 0, creditedMinutes: 0 },
  { date: '2026-11-28', kind: 'FUTURE', workedMinutes: 0, creditedMinutes: 0 },
  { date: '2026-11-29', kind: 'FUTURE', workedMinutes: 0, creditedMinutes: 0 },
];

export const JOB_SITE = {
  id: 'site-3',
  name: 'FTTH Leipzig-Gohlis · Lot 3',
  address: 'Georg-Schumann-Straße 118',
};

/** Friday 27 November, not working yet (the drawn "Home · A"). */
export function snapshotFixture(overrides: Partial<AttendanceStatus> = {}): AttendanceStatus {
  return {
    state: 'NOT_WORKING',
    flags: [],
    openIssues: [],
    policy: RULES,
    serverTime: '2026-11-27T06:10:00Z',
    suggestedJobSite: JOB_SITE,
    today: { date: '2026-11-27', workedMinutes: 0, breakMinutes: 0, targetMinutes: 480 },
    week: {
      isoWeek: 48,
      isoYear: 2026,
      targetMinutes: 2400,
      workedMinutes: 1039,
      creditedMinutes: 480,
      days: WEEK_DAYS,
    },
    ...overrides,
  };
}

/** Working since 07:12 Berlin (06:12Z) with one 30-minute break. */
export function workingSnapshot(
  serverTime: string,
  overrides: Partial<AttendanceStatus> = {},
): AttendanceStatus {
  return snapshotFixture({
    state: 'WORKING',
    serverTime,
    session: {
      id: 'session-1',
      startedAt: '2026-11-27T06:12:00Z',
      jobSite: JOB_SITE,
      startLocationStatus: 'CAPTURED',
      breaks: [{ startedAt: '2026-11-27T08:30:00Z', endedAt: '2026-11-27T09:00:00Z' }],
    },
    ...overrides,
  });
}
