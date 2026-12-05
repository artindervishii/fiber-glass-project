import type { components } from '@/api';

/**
 * Hand-written from the phase-4 contract (§ 1) until `schema.d.ts` is regenerated from the merged backend;
 * then these become `components['schemas'][...]`.
 */
type EmployeeRef = components['schemas']['EmployeeRef'];

export const QUALIFICATION_STATUSES = ['EXPIRED', 'EXPIRING_SOON', 'VALID'] as const;
export type QualificationStatus = (typeof QUALIFICATION_STATUSES)[number];

export interface QualificationResponse {
  id: string;
  employee: EmployeeRef;
  type: { id: string; name: string };
  /** YYYY-MM-DD. */
  issuedOn: string;
  expiresOn?: string;
  status: QualificationStatus;
  /** Negative when expired; absent without `expiresOn`. */
  daysUntilExpiry?: number;
  certificateNumber?: string;
  issuer?: string;
  notes?: string;
  documentId?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface MyQualificationsResponse {
  items: QualificationResponse[];
}
