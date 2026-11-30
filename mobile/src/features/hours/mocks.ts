/**
 * Dev-only timesheet mocks (EXPO_PUBLIC_API_MOCKS=1), shaped like the real contract. The data is built
 * around today: recorded workdays, one annual-leave day, a missed clock-out, Saxony's holidays, today
 * in progress. Deleted before release.
 */
import { addDays, endOfMonth, getISOWeek, getISOWeekYear, startOfISOWeek, startOfMonth } from 'date-fns';

import { defineMocks, json, problem } from '@/api/mocks';
import { zonedTimeToInstant } from '@/features/corrections/time';
import { MOCK_TIME_ZONE, mockCorrections, settleMockCorrections } from '@/features/corrections/mocks';
import { parseLocalDate, toIsoDate } from '@/i18n/format';

import type { TimesheetDay, TimesheetDaySummary, WorkSession } from './types';

const EMPLOYEE_ID = '6f1c2a90-0000-4000-8000-000000002041';
const TARGET = 480;
const SITE = {
  id: '7a3e0c11-0000-4000-8000-000000000003',
  name: 'Leipzig-Gohlis · Lot 3',
  address: 'Georg-Schumann-Straße 118, 04155 Leipzig',
};
const ADDRESS = 'Georg-Schumann-Straße 118, Leipzig';

export const MOCK_HOLIDAYS: Record<string, string> = {
  '2026-01-01': 'Neujahr',
  '2026-04-03': 'Karfreitag',
  '2026-04-06': 'Ostermontag',
  '2026-05-01': 'Tag der Arbeit',
  '2026-05-14': 'Christi Himmelfahrt',
  '2026-05-25': 'Pfingstmontag',
  '2026-10-03': 'Tag der Deutschen Einheit',
  '2026-10-31': 'Reformationstag',
  '2026-11-18': 'Buß- und Bettag',
  '2026-12-25': '1. Weihnachtstag',
  '2026-12-26': '2. Weihnachtstag',
  '2027-01-01': 'Neujahr',
};

const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return zonedTimeToInstant(date, h * 60 + m, MOCK_TIME_ZONE);
};

function todayIso(): string {
  return toIsoDate(new Date());
}

function isWeekend(date: string): boolean {
  const day = parseLocalDate(date).getDay();
  return day === 0 || day === 6;
}

/** Previous working day before today (the missed clock-out). */
function missedDay(): string {
  let cursor = addDays(new Date(), -1);
  while (isWeekend(toIsoDate(cursor)) || MOCK_HOLIDAYS[toIsoDate(cursor)]) cursor = addDays(cursor, -1);
  return toIsoDate(cursor);
}

/** Wednesday of last week (annual leave). */
function leaveDay(): string {
  return toIsoDate(addDays(startOfISOWeek(new Date()), -5));
}

function sessionFor(date: string, variant: number): WorkSession {
  const starts = ['07:02', '06:58', '07:05', '07:10', '06:55'];
  const ends = ['16:14', '16:35', '15:48', '16:02', '16:20'];
  const start = starts[variant % starts.length] as string;
  const end = ends[variant % ends.length] as string;
  const breaks = [
    { startedAt: at(date, '09:30'), endedAt: at(date, '09:45') },
    { startedAt: at(date, '12:15'), endedAt: at(date, '12:45') },
  ];
  const corrected = mockCorrections.find((c) => c.date === date && c.status === 'APPROVED');
  const startedAt = corrected?.requested.startAt ?? at(date, start);
  const endedAt = corrected?.requested.endAt ?? at(date, end);
  const breakMinutes = corrected?.requested.breakMinutes ?? 45;
  return {
    id: `5e55a000-0000-4000-8000-${date.replace(/-/g, '').padStart(12, '0')}`,
    startedAt,
    endedAt,
    breakMinutes,
    breaks,
    workedMinutes: Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60000) - breakMinutes,
    jobSite: SITE,
    startLocation: { status: 'CAPTURED', address: ADDRESS },
    stopLocation: { status: 'CAPTURED', address: ADDRESS },
    flags: corrected ? ['CORRECTED'] : [],
  };
}

function correctionStatuses(date: string): TimesheetDaySummary['statuses'] {
  return mockCorrections.some((c) => c.date === date && c.status === 'PENDING') ? ['CORRECTION_PENDING'] : [];
}

/** Full day as `GET /me/timesheets/days/{date}` returns it. */
export function mockDay(date: string): TimesheetDay {
  settleMockCorrections();
  const today = todayIso();
  const holidayName = MOCK_HOLIDAYS[date];
  const dayType: TimesheetDay['dayType'] = holidayName ? 'HOLIDAY' : isWeekend(date) ? 'WEEKEND' : 'WORKDAY';
  const target = dayType === 'WORKDAY' ? TARGET : 0;
  // Newest first and without cancelled ones, as the server lists them.
  const corrections = mockCorrections
    .filter((c) => c.date === date && c.status !== 'CANCELLED')
    .map((c) => ({ id: c.id, status: c.status, type: c.type }))
    .reverse();
  const base = {
    date,
    employeeId: EMPLOYEE_ID,
    timeZone: MOCK_TIME_ZONE,
    dayType,
    ...(holidayName ? { holidayName } : {}),
    targetMinutes: target,
    corrections,
    breakMinutes: 0,
    workedMinutes: 0,
    creditedMinutes: 0,
    overtimeMinutes: 0,
    sessions: [] as WorkSession[],
    statuses: [] as TimesheetDay['statuses'],
  };
  if (date > today) return { ...base, kind: 'FUTURE' };
  if (date === today) {
    if (dayType !== 'WORKDAY') return { ...base, kind: 'TODAY' };
    const session: WorkSession = {
      id: '5e55a000-0000-4000-8000-0000000000aa',
      startedAt: at(date, '07:12'),
      breakMinutes: 0,
      breaks: [],
      workedMinutes: Math.max(0, Math.round((Date.now() - Date.parse(at(date, '07:12'))) / 60000)),
      jobSite: SITE,
      startLocation: { status: 'CAPTURED', address: ADDRESS },
      flags: [],
    };
    return { ...base, kind: 'TODAY', sessions: [session], workedMinutes: session.workedMinutes };
  }
  if (dayType !== 'WORKDAY') return { ...base, kind: 'OFF' };
  if (date === leaveDay()) {
    return { ...base, kind: 'LEAVE', creditedMinutes: TARGET, leave: { type: 'ANNUAL', status: 'APPROVED' } };
  }
  if (date === missedDay() && !mockCorrections.some((c) => c.date === date && c.status === 'APPROVED')) {
    const session: WorkSession = {
      id: '5e55a000-0000-4000-8000-0000000000bb',
      startedAt: at(date, '07:05'),
      breakMinutes: 45,
      breaks: [{ startedAt: at(date, '12:10'), endedAt: at(date, '12:55') }],
      workedMinutes: 0,
      jobSite: SITE,
      startLocation: { status: 'CAPTURED', address: ADDRESS },
      flags: ['MISSING_CLOCK_OUT'],
    };
    return {
      ...base,
      kind: 'OPEN',
      sessions: [session],
      breakMinutes: 45,
      statuses: ['MISSING_CLOCK_OUT', ...correctionStatuses(date)],
      suggestedEndAt: at(date, '16:20'),
    };
  }
  const variant = parseLocalDate(date).getDate();
  const session = sessionFor(date, variant);
  return {
    ...base,
    kind: 'RECORDED',
    sessions: [session],
    breakMinutes: session.breakMinutes,
    workedMinutes: session.workedMinutes,
    overtimeMinutes: Math.max(0, session.workedMinutes - TARGET),
    statuses: correctionStatuses(date),
  };
}

function summary(day: TimesheetDay): TimesheetDaySummary {
  const first = day.sessions[0];
  const last = day.sessions[day.sessions.length - 1];
  return {
    date: day.date,
    dayType: day.dayType,
    ...(day.holidayName ? { holidayName: day.holidayName } : {}),
    kind: day.kind,
    ...(day.leave ? { leave: day.leave } : {}),
    statuses: day.statuses,
    targetMinutes: day.targetMinutes,
    workedMinutes: day.workedMinutes,
    breakMinutes: day.breakMinutes,
    creditedMinutes: day.creditedMinutes,
    inProgress: Boolean(last && !last.endedAt && day.kind === 'TODAY'),
    ...(first ? { firstStartAt: first.startedAt } : {}),
    ...(last?.endedAt ? { lastEndAt: last.endedAt } : {}),
  };
}

function totals(days: TimesheetDay[]) {
  const sum = (pick: (d: TimesheetDay) => number) => days.reduce((acc, d) => acc + pick(d), 0);
  const target = sum((d) => d.targetMinutes);
  const worked = sum((d) => d.workedMinutes);
  const credited = sum((d) => d.creditedMinutes);
  return {
    targetMinutes: target,
    workedMinutes: worked,
    creditedMinutes: credited,
    breakMinutes: sum((d) => d.breakMinutes),
    overtimeMinutes: sum((d) => d.overtimeMinutes),
    remainingMinutes: Math.max(0, target - worked - credited),
    workingDays: days.filter((d) => d.dayType === 'WORKDAY').length,
    workedDays: days.filter((d) => d.sessions.length > 0).length,
  };
}

function range(from: Date, to: Date): TimesheetDay[] {
  const days: TimesheetDay[] = [];
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) days.push(mockDay(toIsoDate(cursor)));
  return days;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export default defineMocks([
  {
    method: 'GET',
    path: '/api/v1/me/timesheets/week',
    handle: ({ query }) => {
      const date = query.get('date') ?? '';
      if (!ISO_DATE.test(date))
        return problem(400, 'VALIDATION_FAILED', [{ field: 'date', code: 'INVALID_FORMAT' }]);
      const start = startOfISOWeek(parseLocalDate(date));
      const days = range(start, addDays(start, 6));
      return json(200, {
        employeeId: EMPLOYEE_ID,
        startDate: toIsoDate(start),
        endDate: toIsoDate(addDays(start, 6)),
        isoYear: getISOWeekYear(start),
        isoWeek: getISOWeek(start),
        days: days.map(summary),
        ...totals(days),
      });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/timesheets/month',
    handle: ({ query }) => {
      const month = query.get('month') ?? '';
      if (!/^\d{4}-\d{2}$/.test(month))
        return problem(400, 'VALIDATION_FAILED', [{ field: 'month', code: 'INVALID_FORMAT' }]);
      const start = startOfMonth(parseLocalDate(`${month}-01`));
      const end = endOfMonth(start);
      const days = range(start, end);
      return json(200, {
        employeeId: EMPLOYEE_ID,
        month,
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        days: days.map(summary),
        weeks: [],
        ...totals(days),
      });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/timesheets/days/{date}',
    handle: ({ params }) => {
      const date = params.date ?? '';
      if (!ISO_DATE.test(date))
        return problem(400, 'VALIDATION_FAILED', [{ field: 'date', code: 'INVALID_FORMAT' }]);
      return json(200, mockDay(date));
    },
  },
]);
