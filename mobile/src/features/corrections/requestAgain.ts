import type { CorrectionRef } from '@/features/hours/types';

import type { CreateCorrection, TimeCorrection, TimeValues } from './types';

/**
 * The correction a day's banner is about: an open one, else the newest one if it was rejected (an
 * approval after it has fixed the day). The server lists a day's corrections newest first.
 */
export function dayCorrectionState(corrections: readonly CorrectionRef[]): {
  pending?: CorrectionRef;
  rejected?: CorrectionRef;
} {
  const pending = corrections.find((c) => c.status === 'PENDING');
  if (pending) return { pending };
  const newest = corrections[0];
  return newest?.status === 'REJECTED' ? { rejected: newest } : {};
}

function definedValues(values: TimeValues): TimeValues {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as TimeValues;
}

/**
 * "Request again with 15:50": the rejected request resent with the supervisor's proposal applied.
 * Null when the supervisor proposed nothing.
 */
export function requestAgainBody(rejected: TimeCorrection): CreateCorrection | null {
  const proposal = rejected.reviewerProposal ? definedValues(rejected.reviewerProposal) : {};
  if (Object.keys(proposal).length === 0) return null;
  return {
    date: rejected.date,
    ...(rejected.sessionId ? { sessionId: rejected.sessionId } : {}),
    type: rejected.type,
    reasonCode: rejected.reasonCode,
    requested: { ...definedValues(rejected.requested), ...proposal },
  };
}

/** The proposed value named on the button: end time, else start time, else the break length. */
export function proposalHighlight(
  proposal: TimeValues | undefined,
): { kind: 'time'; instant: string } | { kind: 'break'; minutes: number } | null {
  if (!proposal) return null;
  if (proposal.endAt) return { kind: 'time', instant: proposal.endAt };
  if (proposal.startAt) return { kind: 'time', instant: proposal.startAt };
  if (proposal.breakMinutes !== undefined) return { kind: 'break', minutes: proposal.breakMinutes };
  return null;
}
