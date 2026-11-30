import { z } from 'zod';

import type { TimesheetDay, WorkSession } from '@/features/hours/types';

import { instantToHhmm, minutesBetween, parseHhmm, zonedTimeToInstant } from './time';
import type { CorrectionReason, CorrectionType, CreateCorrection } from './types';

export const BREAK_STEP_MINUTES = 5;
export const MAX_BREAK_MINUTES = 240;
export const NOTE_MAX_LENGTH = 500;

/** Validation codes, localized in the `corrections` namespace (`validation.<code>`). */
export type CorrectionValidationCode =
  | 'START_REQUIRED'
  | 'START_INVALID'
  | 'END_REQUIRED'
  | 'END_INVALID'
  | 'END_BEFORE_START'
  | 'BREAK_TOO_LONG'
  | 'REASON_REQUIRED'
  | 'NOTE_TOO_LONG';

const reasonSchema = z.enum([
  'FORGOT_TO_START',
  'FORGOT_TO_STOP',
  'FORGOT_BREAK',
  'BATTERY_EMPTY',
  'NO_SIGNAL',
  'OTHER',
]);

export const correctionFormSchema = z
  .object({
    start: z.string(),
    end: z.string(),
    breakMinutes: z.number().int().min(0).max(MAX_BREAK_MINUTES),
    reason: reasonSchema.nullable(),
    note: z.string().max(NOTE_MAX_LENGTH, 'NOTE_TOO_LONG'),
  })
  .superRefine((values, ctx) => {
    const issue = (path: 'start' | 'end' | 'breakMinutes' | 'reason', message: CorrectionValidationCode) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const start = parseHhmm(values.start);
    const end = parseHhmm(values.end);
    if (!values.start.trim()) issue('start', 'START_REQUIRED');
    else if (start === null) issue('start', 'START_INVALID');
    if (!values.end.trim()) issue('end', 'END_REQUIRED');
    else if (end === null) issue('end', 'END_INVALID');
    else if (start !== null && end <= start) issue('end', 'END_BEFORE_START');
    if (start !== null && end !== null && end > start && values.breakMinutes >= end - start) {
      issue('breakMinutes', 'BREAK_TOO_LONG');
    }
    if (!values.reason) issue('reason', 'REASON_REQUIRED');
  });

export type CorrectionFormValues = z.infer<typeof correctionFormSchema>;

/** The session a correction is about: the requested one, else the one without an end, else none. */
export function targetSession(day: TimesheetDay, sessionId?: string): WorkSession | undefined {
  if (sessionId) return day.sessions.find((s) => s.id === sessionId);
  return day.sessions.find((s) => !s.endedAt || s.flags.includes('MISSING_CLOCK_OUT'));
}

function isMissingEnd(session: WorkSession): boolean {
  return !session.endedAt || session.flags.includes('MISSING_CLOCK_OUT');
}

/** Initial values: the recorded times, with the crew's clock-out suggested for a missing end. */
export function initialValues(
  day: TimesheetDay,
  session: WorkSession | undefined,
  reason: CorrectionReason | null,
): CorrectionFormValues {
  const timeZone = day.timeZone;
  const end = session && !isMissingEnd(session) ? session.endedAt : day.suggestedEndAt;
  return {
    start: session ? instantToHhmm(session.startedAt, timeZone) : '',
    end: end ? instantToHhmm(end, timeZone) : '',
    breakMinutes: session?.breakMinutes ?? 0,
    reason,
    note: '',
  };
}

/** Reasons offered as chips: the "forgot" reason that fits the situation first. */
export function reasonChoices(session: WorkSession | undefined): readonly CorrectionReason[] {
  if (!session) return ['FORGOT_TO_START', 'BATTERY_EMPTY', 'NO_SIGNAL', 'OTHER'];
  if (isMissingEnd(session)) return ['FORGOT_TO_STOP', 'BATTERY_EMPTY', 'NO_SIGNAL', 'OTHER'];
  return ['FORGOT_TO_STOP', 'FORGOT_BREAK', 'BATTERY_EMPTY', 'OTHER'];
}

/** What kind of correction the entered values amount to. */
export function correctionType(
  session: WorkSession | undefined,
  values: CorrectionFormValues,
  timeZone?: string,
): CorrectionType {
  if (!session) return 'MISSING_START';
  if (isMissingEnd(session)) return 'MISSING_END';
  const sameStart = instantToHhmm(session.startedAt, timeZone) === values.start;
  const sameEnd = session.endedAt ? instantToHhmm(session.endedAt, timeZone) === values.end : false;
  return sameStart && sameEnd ? 'WRONG_BREAK' : 'WRONG_TIMES';
}

/** Request body for `POST /me/time-corrections` from valid form values. */
export function buildCorrectionRequest(
  day: TimesheetDay,
  session: WorkSession | undefined,
  values: CorrectionFormValues,
): CreateCorrection {
  const start = parseHhmm(values.start);
  const end = parseHhmm(values.end);
  if (start === null || end === null || !values.reason) throw new Error('Correction form is not valid');
  const type = correctionType(session, values, day.timeZone);
  const note = values.note.trim();
  return {
    date: day.date,
    ...(session ? { sessionId: session.id } : {}),
    type,
    reasonCode: values.reason,
    requested:
      type === 'WRONG_BREAK'
        ? { breakMinutes: values.breakMinutes }
        : {
            startAt: zonedTimeToInstant(day.date, start, day.timeZone),
            endAt: zonedTimeToInstant(day.date, end, day.timeZone),
            breakMinutes: values.breakMinutes,
          },
    ...(note ? { note } : {}),
  };
}

/**
 * "New total for this day" while editing: the server's minutes for the day's other sessions plus the
 * entered span minus the break. Only a preview; the result screen shows the server's figure.
 */
export function previewDayTotal(
  day: TimesheetDay,
  session: WorkSession | undefined,
  values: Pick<CorrectionFormValues, 'start' | 'end' | 'breakMinutes'>,
): number | null {
  const start = parseHhmm(values.start);
  const end = parseHhmm(values.end);
  if (start === null || end === null || end <= start || values.breakMinutes >= end - start) return null;
  const span = minutesBetween(
    zonedTimeToInstant(day.date, start, day.timeZone),
    zonedTimeToInstant(day.date, end, day.timeZone),
  );
  const others = day.sessions
    .filter((s) => s.id !== session?.id)
    .reduce((sum, s) => sum + s.workedMinutes, 0);
  return others + span - values.breakMinutes;
}

/** Maps server field paths ("requested.endAt") to form fields. */
export function formFieldFor(serverField: string): keyof CorrectionFormValues | null {
  if (serverField.endsWith('startAt')) return 'start';
  if (serverField.endsWith('endAt')) return 'end';
  if (serverField.endsWith('breakMinutes')) return 'breakMinutes';
  if (serverField === 'reasonCode') return 'reason';
  if (serverField === 'note') return 'note';
  return null;
}
