import type { components } from '@/api';

type Schemas = components['schemas'];

export type QualificationResponse = Schemas['QualificationResponse'];
export type MyQualificationsResponse = Schemas['QualificationListResponse'];
export type QualificationStatus = QualificationResponse['status'];

/** Display order: what needs action first. */
export const QUALIFICATION_STATUSES = [
  'EXPIRED',
  'EXPIRING_SOON',
  'VALID',
] as const satisfies readonly QualificationStatus[];
