import { missingClockOutDay, session } from '@/features/hours/__tests__/fixtures';

import {
  buildCorrectionRequest,
  correctionFormSchema,
  correctionType,
  formFieldFor,
  initialValues,
  reasonChoices,
  targetSession,
  validRequest,
  type CorrectionFormValues,
} from '../correctionForm';
import { dayCorrectionState, proposalHighlight, requestAgainBody } from '../requestAgain';
import type { TimeCorrection } from '../types';

const values = (overrides: Partial<CorrectionFormValues> = {}): CorrectionFormValues => ({
  start: '07:05',
  end: '16:20',
  breakMinutes: 45,
  reason: 'FORGOT_TO_STOP',
  note: '',
  ...overrides,
});

function issues(input: CorrectionFormValues): Record<string, string> {
  const result = correctionFormSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

describe('correction validation', () => {
  it('accepts a complete correction', () => {
    expect(issues(values())).toEqual({});
  });

  it('requires start, end and a reason', () => {
    expect(issues(values({ start: '', end: '', reason: null }))).toEqual({
      start: 'START_REQUIRED',
      end: 'END_REQUIRED',
      reason: 'REASON_REQUIRED',
    });
  });

  it('rejects malformed times', () => {
    expect(issues(values({ start: '7:6', end: '25:00' }))).toEqual({
      start: 'START_INVALID',
      end: 'END_INVALID',
    });
  });

  it('needs the end after the start (forms/correction-validation)', () => {
    expect(issues(values({ end: '06:40' }))).toEqual({ end: 'END_BEFORE_START' });
    expect(issues(values({ end: '07:05' }))).toEqual({ end: 'END_BEFORE_START' });
  });

  it('needs the break to be shorter than the span', () => {
    expect(issues(values({ start: '07:00', end: '07:30', breakMinutes: 30 }))).toEqual({
      breakMinutes: 'BREAK_TOO_LONG',
    });
  });
});

describe('correction request', () => {
  it('starts from the recorded values with the crew’s clock-out suggested', () => {
    const day = missingClockOutDay();
    expect(initialValues(day, targetSession(day), 'FORGOT_TO_STOP')).toEqual({
      start: '07:05',
      end: '16:20',
      breakMinutes: 45,
      reason: 'FORGOT_TO_STOP',
      note: '',
    });
  });

  it('builds a MISSING_END request with UTC instants in the employee zone', () => {
    const day = missingClockOutDay();
    expect(buildCorrectionRequest(day, targetSession(day), values({ note: '  ' }))).toEqual({
      date: '2026-11-26',
      sessionId: '11111111-1111-4111-8111-111111111111',
      type: 'MISSING_END',
      reasonCode: 'FORGOT_TO_STOP',
      requested: { startAt: '2026-11-26T06:05:00Z', endAt: '2026-11-26T15:20:00Z', breakMinutes: 45 },
    });
  });

  it('sends a time left as recorded unchanged, seconds included', () => {
    const complete = session({
      startedAt: '2026-11-26T06:05:23Z',
      endedAt: '2026-11-26T15:20:41Z',
      flags: [],
    });
    const day = missingClockOutDay({ sessions: [complete], statuses: [] });
    // Only the start moves (07:05 → 06:30 in Berlin); the end stays exactly as the app recorded it.
    expect(buildCorrectionRequest(day, complete, values({ start: '06:30' })).requested).toEqual({
      startAt: '2026-11-26T05:30:00Z',
      endAt: '2026-11-26T15:20:41Z',
      breakMinutes: 45,
    });
  });

  it('tells a break-only change from changed times', () => {
    const complete = session({ endedAt: '2026-11-26T15:00:00Z', flags: [] });
    expect(correctionType(complete, values({ end: '16:00', breakMinutes: 30 }), 'Europe/Berlin')).toBe(
      'WRONG_BREAK',
    );
    expect(correctionType(complete, values({ end: '16:30' }), 'Europe/Berlin')).toBe('WRONG_TIMES');
    expect(correctionType(undefined, values(), 'Europe/Berlin')).toBe('MISSING_START');
    const day = missingClockOutDay({ sessions: [complete], statuses: [] });
    expect(
      buildCorrectionRequest(day, complete, values({ end: '16:00', breakMinutes: 30 })).requested,
    ).toEqual({
      breakMinutes: 30,
    });
  });

  it('offers the reason that fits the situation first', () => {
    expect(reasonChoices(undefined)[0]).toBe('FORGOT_TO_START');
    expect(reasonChoices(session())[0]).toBe('FORGOT_TO_STOP');
    expect(reasonChoices(session({ endedAt: '2026-11-26T15:00:00Z', flags: [] }))).toContain('FORGOT_BREAK');
  });

  it('asks the server for a preview only while the values are valid', () => {
    const day = missingClockOutDay();
    expect(validRequest(day, targetSession(day), values())).toMatchObject({ type: 'MISSING_END' });
    expect(validRequest(day, targetSession(day), values({ end: '06:40' }))).toBeNull();
    expect(validRequest(day, targetSession(day), values({ reason: null }))).toBeNull();
  });

  it('maps server field errors to form fields', () => {
    expect(formFieldFor('requested.endAt')).toBe('end');
    expect(formFieldFor('requested.startAt')).toBe('start');
    expect(formFieldFor('requested.breakMinutes')).toBe('breakMinutes');
    expect(formFieldFor('reasonCode')).toBe('reason');
    expect(formFieldFor('date')).toBeNull();
  });
});

describe('rejected correction', () => {
  const rejected: TimeCorrection = {
    id: 'c-1',
    employee: { id: 'e', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
    date: '2026-11-26',
    sessionId: 's-1',
    type: 'MISSING_END',
    reasonCode: 'FORGOT_TO_STOP',
    requested: { startAt: '2026-11-26T06:05:00Z', endAt: '2026-11-26T15:20:00Z', breakMinutes: 45 },
    reviewerProposal: { endAt: '2026-11-26T14:50:00Z' },
    status: 'REJECTED',
    submittedAt: '2026-11-27T06:31:00Z',
    version: 1,
  };

  it('resends the request with the supervisor’s time (field/correction-rejected)', () => {
    expect(requestAgainBody(rejected)).toEqual({
      date: '2026-11-26',
      sessionId: 's-1',
      type: 'MISSING_END',
      reasonCode: 'FORGOT_TO_STOP',
      requested: { startAt: '2026-11-26T06:05:00Z', endAt: '2026-11-26T14:50:00Z', breakMinutes: 45 },
    });
    expect(proposalHighlight(rejected.reviewerProposal)).toEqual({
      kind: 'time',
      instant: '2026-11-26T14:50:00Z',
    });
  });

  it('has nothing to resend without a proposal', () => {
    expect(requestAgainBody({ ...rejected, reviewerProposal: undefined })).toBeNull();
    expect(proposalHighlight({ breakMinutes: 30 })).toEqual({ kind: 'break', minutes: 30 });
  });

  it('shows the newest open or rejected correction on the day (server lists newest first)', () => {
    const ref = (id: string, status: TimeCorrection['status']) => ({
      id,
      status,
      type: 'MISSING_END' as const,
    });
    expect(dayCorrectionState([ref('b', 'PENDING'), ref('a', 'REJECTED')])).toEqual({
      pending: ref('b', 'PENDING'),
    });
    expect(dayCorrectionState([ref('a', 'REJECTED')])).toEqual({ rejected: ref('a', 'REJECTED') });
    // Approved after the rejection: the day is fixed, no banner (seen on the merged backend).
    expect(dayCorrectionState([ref('b', 'APPROVED'), ref('a', 'REJECTED')])).toEqual({});
    expect(dayCorrectionState([ref('b', 'REJECTED'), ref('a', 'APPROVED')])).toEqual({
      rejected: ref('b', 'REJECTED'),
    });
  });
});
