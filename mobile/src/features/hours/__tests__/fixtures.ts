import type { TimesheetDay, TimesheetDaySummary, TimesheetWeek, WorkSession } from '../types';

export const TZ = 'Europe/Berlin';

export function summary(
  overrides: Partial<TimesheetDaySummary> & Pick<TimesheetDaySummary, 'date'>,
): TimesheetDaySummary {
  return {
    dayType: 'WORKDAY',
    kind: 'RECORDED',
    statuses: [],
    targetMinutes: 480,
    workedMinutes: 0,
    breakMinutes: 0,
    creditedMinutes: 0,
    inProgress: false,
    ...overrides,
  };
}

/** Week 48 of 2026 as drawn on hours/week. */
export function week48(): TimesheetWeek {
  const days: TimesheetDaySummary[] = [
    summary({
      date: '2026-11-23',
      firstStartAt: '2026-11-23T06:02:00Z',
      lastEndAt: '2026-11-23T15:14:00Z',
      workedMinutes: 507,
      breakMinutes: 45,
    }),
    summary({
      date: '2026-11-24',
      firstStartAt: '2026-11-24T05:58:00Z',
      lastEndAt: '2026-11-24T15:35:00Z',
      workedMinutes: 532,
      breakMinutes: 45,
    }),
    summary({
      date: '2026-11-25',
      kind: 'LEAVE',
      creditedMinutes: 480,
      leave: { type: 'ANNUAL', status: 'APPROVED' },
    }),
    summary({
      date: '2026-11-26',
      kind: 'OPEN',
      firstStartAt: '2026-11-26T06:05:00Z',
      statuses: ['MISSING_CLOCK_OUT'],
      breakMinutes: 45,
    }),
    summary({
      date: '2026-11-27',
      kind: 'TODAY',
      firstStartAt: '2026-11-27T06:12:00Z',
      inProgress: true,
      workedMinutes: 242,
    }),
    summary({ date: '2026-11-28', kind: 'OFF', dayType: 'WEEKEND', targetMinutes: 0 }),
    summary({ date: '2026-11-29', kind: 'OFF', dayType: 'WEEKEND', targetMinutes: 0 }),
  ];
  return {
    employeeId: 'emp-1',
    startDate: '2026-11-23',
    endDate: '2026-11-29',
    isoYear: 2026,
    isoWeek: 48,
    days,
    targetMinutes: 2400,
    workedMinutes: 1039,
    creditedMinutes: 480,
    breakMinutes: 135,
    overtimeMinutes: 0,
    remainingMinutes: 881,
    workingDays: 5,
    workedDays: 4,
  };
}

export function session(overrides: Partial<WorkSession> = {}): WorkSession {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    startedAt: '2026-11-26T06:05:00Z',
    breakMinutes: 45,
    breaks: [{ startedAt: '2026-11-26T11:10:00Z', endedAt: '2026-11-26T11:55:00Z' }],
    workedMinutes: 0,
    jobSite: { id: '22222222-2222-4222-8222-222222222222', name: 'Leipzig-Gohlis · Lot 3' },
    startLocation: { status: 'CAPTURED', address: 'Georg-Schumann-Straße 118, Leipzig' },
    flags: ['MISSING_CLOCK_OUT'],
    ...overrides,
  };
}

/** Thursday 26 Nov 2026: started 07:05 Berlin time, never stopped (hours/day-details-missing-clock-out). */
export function missingClockOutDay(overrides: Partial<TimesheetDay> = {}): TimesheetDay {
  return {
    date: '2026-11-26',
    employeeId: 'emp-1',
    timeZone: TZ,
    dayType: 'WORKDAY',
    kind: 'OPEN',
    targetMinutes: 480,
    workedMinutes: 0,
    breakMinutes: 45,
    creditedMinutes: 0,
    overtimeMinutes: 0,
    sessions: [session()],
    corrections: [],
    statuses: ['MISSING_CLOCK_OUT'],
    suggestedEndAt: '2026-11-26T15:20:00Z',
    ...overrides,
  };
}
