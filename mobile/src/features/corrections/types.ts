import type { components } from '@/api';

type Schemas = components['schemas'];

export type TimeCorrection = Schemas['TimeCorrectionResponse'];
export type CreateCorrection = Schemas['CreateTimeCorrectionRequest'];
export type TimeValues = Schemas['TimeValues'];
export type CorrectionType = CreateCorrection['type'];
export type CorrectionReason = CreateCorrection['reasonCode'];
export type CorrectionStatus = TimeCorrection['status'];

export const CORRECTION_REASONS: readonly CorrectionReason[] = [
  'FORGOT_TO_START',
  'FORGOT_TO_STOP',
  'FORGOT_BREAK',
  'BATTERY_EMPTY',
  'NO_SIGNAL',
  'OTHER',
];

export function isCorrectionReason(value: unknown): value is CorrectionReason {
  return typeof value === 'string' && (CORRECTION_REASONS as readonly string[]).includes(value);
}
