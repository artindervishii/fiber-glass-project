import { z } from 'zod';

import type { CreateLeaveRequest, LeavePreview, LeaveType } from './types';

export const LEAVE_NOTE_MAX_LENGTH = 500;

/** Validation codes, localized in the `leave` namespace (`validation.<code>`). */
export type LeaveValidationCode = 'FROM_REQUIRED' | 'TO_REQUIRED' | 'RANGE_INVALID' | 'NOTE_TOO_LONG';

export const leaveFormSchema = z
  .object({
    type: z.enum(['ANNUAL', 'SICK', 'UNPAID', 'OTHER']),
    from: z.string().nullable(),
    to: z.string().nullable(),
    note: z.string().max(LEAVE_NOTE_MAX_LENGTH, 'NOTE_TOO_LONG'),
  })
  .superRefine((values, ctx) => {
    if (!values.from) ctx.addIssue({ code: 'custom', path: ['from'], message: 'FROM_REQUIRED' });
    if (!values.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'TO_REQUIRED' });
    if (values.from && values.to && values.to < values.from) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'RANGE_INVALID' });
    }
  });

export type LeaveFormValues = z.infer<typeof leaveFormSchema>;

/** What the server preview means for the form. */
export interface PreviewVerdict {
  /** Not enough annual leave: offer the shorter range or the rest as unpaid. */
  shortfall: boolean;
  /** Pending or approved leave in the same range. */
  overlap: boolean;
  /** The range has no working day (weekend, holidays only). */
  noWorkingDays: boolean;
}

export function previewVerdict(type: LeaveType, preview: LeavePreview | undefined): PreviewVerdict {
  if (!preview) return { shortfall: false, overlap: false, noWorkingDays: false };
  return {
    shortfall: type === 'ANNUAL' && preview.shortfallDays > 0,
    overlap: preview.overlapping.length > 0,
    noWorkingDays: preview.workingDays === 0,
  };
}

/**
 * Working days the balance covers for this range. The server checks each year against that year's
 * balance, so for a range across New Year this is more than the start year's `balanceBefore`.
 */
export function coveredDays(preview: Pick<LeavePreview, 'workingDays' | 'shortfallDays'>): number {
  return Math.max(0, preview.workingDays - preview.shortfallDays);
}

export function canSubmit(verdict: PreviewVerdict): boolean {
  return !verdict.shortfall && !verdict.overlap && !verdict.noWorkingDays;
}

/** Request body from valid values. `takeShortfallAsUnpaid` is the "Request N days as unpaid leave" path. */
export function buildLeaveRequest(
  values: LeaveFormValues,
  {
    documentIds = [],
    takeShortfallAsUnpaid = false,
  }: { documentIds?: string[]; takeShortfallAsUnpaid?: boolean } = {},
): CreateLeaveRequest {
  if (!values.from || !values.to) throw new Error('Leave form is not valid');
  const note = values.note.trim();
  return {
    type: values.type,
    startDate: values.from,
    endDate: values.to,
    ...(note ? { note } : {}),
    ...(documentIds.length > 0 ? { documentIds } : {}),
    ...(takeShortfallAsUnpaid ? { takeShortfallAsUnpaid: true } : {}),
  };
}

/** Maps server field names to form fields. */
export function leaveFieldFor(serverField: string): keyof LeaveFormValues | null {
  switch (serverField) {
    case 'startDate':
      return 'from';
    case 'endDate':
      return 'to';
    case 'note':
      return 'note';
    case 'type':
      return 'type';
    default:
      return null;
  }
}
