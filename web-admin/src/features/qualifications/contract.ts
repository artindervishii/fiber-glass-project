import type { Client } from 'openapi-fetch';
import type { components } from '@/api/schema';
import { api } from '@/lib/api/client';

/*
 * Phase-4 contract types (qualifications and the dashboard's compliance figures), written by hand from the
 * orchestrator's contract until the regenerated `schema.d.ts` is on main. The names match the backend's schemas,
 * so the switch is: import them from `components['schemas']`, call `api` instead of `contractApi`, delete this
 * file. The briefings feature keeps its own file of the same kind.
 */

type EmployeeRef = components['schemas']['EmployeeRef'];
type Problem = components['schemas']['Problem'];
type Ref = { id: string; name: string };

export type QualificationStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';

export interface QualificationTypeResponse {
  id: string;
  name: string;
  description?: string;
  defaultValidityMonths?: number;
  reminderDays: number;
  active: boolean;
  inUse: boolean;
  version: number;
}

export interface QualificationTypeRequest {
  name: string;
  description?: string;
  defaultValidityMonths?: number;
  reminderDays: number;
  active: boolean;
  version?: number;
}

export interface QualificationResponse {
  id: string;
  employee: EmployeeRef;
  type: Ref;
  issuedOn: string;
  expiresOn?: string;
  status: QualificationStatus;
  /** Negative when expired; absent without an expiry date. */
  daysUntilExpiry?: number;
  certificateNumber?: string;
  issuer?: string;
  notes?: string;
  documentId?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface QualificationRequest {
  typeId: string;
  issuedOn: string;
  expiresOn?: string;
  certificateNumber?: string;
  issuer?: string;
  notes?: string;
  documentId?: string;
  version?: number;
}

export interface QualificationSummaryResponse {
  valid: number;
  expiringSoon: number;
  expired: number;
  employeesWithIssues: number;
}

export interface QualificationMatrixCell {
  typeId: string;
  status: QualificationStatus;
  expiresOn?: string;
  qualificationId: string;
}

export interface QualificationMatrixRow {
  employee: EmployeeRef;
  team?: Ref;
  cells: QualificationMatrixCell[];
}

export interface QualificationMatrixResponse {
  types: Ref[];
  items: QualificationMatrixRow[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/** `GET /dashboard/overview` → `compliance`, present when the caller may read qualifications or briefings of others. */
export interface DashboardCompliance {
  qualificationsExpiringSoon: number;
  qualificationsExpired: number;
  briefingsOverdueRecipients: number;
  briefingsOpen: number;
}

export interface PageOf<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/* openapi-fetch operation shapes, as openapi-typescript writes them. */

type Json<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };
type NoContent = { headers: { [name: string]: unknown }; content?: never };
type Errors = {
  '4XX': { headers: { [name: string]: unknown }; content: { 'application/problem+json': Problem } };
  '5XX': { headers: { [name: string]: unknown }; content: { 'application/problem+json': Problem } };
};
type Parameters<Q, P> = { query?: Q; header?: never; cookie?: never } & ([P] extends [never]
  ? { path?: never }
  : { path: P });
type Body<B> = [B] extends [never]
  ? { requestBody?: never }
  : { requestBody: { content: { 'application/json': B } } };

/** One operation: path and query parameters, JSON body and the success answer (204 for `void`). */
export type Operation<P, Q, B, R, S extends 200 | 201 = 200> = { parameters: Parameters<Q, P> } & Body<B> & {
    responses: ([R] extends [void] ? { 204: NoContent } : { [K in S]: Json<R> }) & Errors;
  };

type TypePath = { typeId: string };
type QualificationPath = { qualificationId: string };
type EmployeePath = { employeeId: string };

export type QualificationListQuery = {
  employeeId?: string;
  teamId?: string;
  typeId?: string;
  status?: QualificationStatus;
  q?: string;
  page?: number;
  size?: number;
  sort?: string[];
};

export interface QualificationPaths {
  '/api/v1/qualification-types': {
    get: Operation<never, { includeInactive?: boolean }, never, QualificationTypeResponse[]>;
    post: Operation<never, never, QualificationTypeRequest, QualificationTypeResponse, 201>;
  };
  '/api/v1/qualification-types/{typeId}': {
    put: Operation<TypePath, never, QualificationTypeRequest, QualificationTypeResponse>;
    delete: Operation<TypePath, never, never, void>;
  };
  '/api/v1/qualifications': {
    get: Operation<never, QualificationListQuery, never, PageOf<QualificationResponse>>;
  };
  '/api/v1/qualifications/summary': {
    get: Operation<never, { teamId?: string }, never, QualificationSummaryResponse>;
  };
  '/api/v1/qualifications/matrix': {
    get: Operation<
      never,
      { teamId?: string; q?: string; allTypes?: boolean; page?: number; size?: number },
      never,
      QualificationMatrixResponse
    >;
  };
  '/api/v1/qualifications/{qualificationId}': {
    put: Operation<QualificationPath, never, QualificationRequest, QualificationResponse>;
    delete: Operation<QualificationPath, never, never, void>;
  };
  '/api/v1/employees/{employeeId}/qualifications': {
    get: Operation<EmployeePath, never, never, { items: QualificationResponse[] }>;
    post: Operation<EmployeePath, never, QualificationRequest, QualificationResponse, 201>;
  };
}

/**
 * The typed client for the phase-4 paths: the same client instance as `api` (same middleware and BFF base URL),
 * typed with the hand-written paths until the generated schema has them.
 */
export const qualificationsApi = api as unknown as Client<QualificationPaths>;
