import type { Client } from 'openapi-fetch';
import type { components } from '@/api/schema';
import { api } from '@/lib/api/client';
import type { Operation, PageOf } from '@/features/qualifications/contract';

/*
 * Phase-4 contract types for safety briefings, written by hand from the orchestrator's contract until the
 * regenerated `schema.d.ts` is on main. The names match the backend's schemas, so the switch is: import them
 * from `components['schemas']`, call `api` instead of `briefingsApi`, delete this file.
 */

type EmployeeRef = components['schemas']['EmployeeRef'];
type Ref = { id: string; name: string };

export type BriefingStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type BriefingAudienceType = 'ALL' | 'TEAMS' | 'EMPLOYEES';
export type BriefingRecipientStatus = 'PENDING' | 'CONFIRMED';

export interface BriefingQuestion {
  id: string;
  text: string;
  options: { id: string; text: string }[];
  /** Only for `briefings.manage` holders; readers get the questions without the answer. */
  correctOptionId?: string;
}

/**
 * A question as a request sends it. The server assigns new ids; the correct option is named by its 0-based
 * index (or by `correctOptionId`, the id of one of the options sent).
 */
export interface BriefingQuestionRequest {
  id?: string;
  text: string;
  options: { id?: string; text: string }[];
  correctOptionId?: string;
  correctOptionIndex?: number;
}

export interface BriefingRequest {
  title: string;
  content: string;
  contactPerson: { employeeId?: string; name?: string; phone?: string };
  audience: { type: BriefingAudienceType; teamIds?: string[]; employeeIds?: string[] };
  dueOn: string;
  repeatEveryMonths?: number;
  questions?: BriefingQuestionRequest[];
  attachmentDocumentId?: string;
  version?: number;
}

export interface BriefingSummaryResponse {
  id: string;
  title: string;
  status: BriefingStatus;
  dueOn: string;
  publishedAt?: string;
  repeatEveryMonths?: number;
  audienceType: BriefingAudienceType;
  recipients: number;
  confirmed: number;
  overdue: number;
  previousBriefingId?: string;
  nextRoundOn?: string;
  createdBy?: EmployeeRef;
  updatedAt: string;
  version: number;
}

export interface BriefingDetailResponse extends BriefingSummaryResponse {
  content: string;
  contactPerson: { employee?: EmployeeRef; name?: string; phone?: string };
  audience: { type: BriefingAudienceType; teams?: Ref[]; employees?: EmployeeRef[] };
  questions: BriefingQuestion[];
  attachment?: { documentId: string; fileName: string; sizeBytes: number };
}

export interface BriefingRecipientResponse {
  employee: EmployeeRef;
  team?: Ref;
  status: BriefingRecipientStatus;
  overdue: boolean;
  confirmedAt?: string;
  attempts: number;
}

export interface BriefingAttachmentResponse {
  documentId: string;
  fileName: string;
  sizeBytes: number;
}

type Id = { briefingId: string };

export type BriefingListQuery = {
  status?: BriefingStatus;
  q?: string;
  overdueOnly?: boolean;
  page?: number;
  size?: number;
  sort?: string[];
};

export type RecipientListQuery = {
  status?: BriefingRecipientStatus;
  teamId?: string;
  overdueOnly?: boolean;
  q?: string;
  page?: number;
  size?: number;
};

export interface BriefingPaths {
  '/api/v1/briefings': {
    get: Operation<never, BriefingListQuery, never, PageOf<BriefingSummaryResponse>>;
    post: Operation<never, never, BriefingRequest, BriefingDetailResponse, 201>;
  };
  '/api/v1/briefings/{briefingId}': {
    get: Operation<Id, never, never, BriefingDetailResponse>;
    put: Operation<Id, never, BriefingRequest, BriefingDetailResponse>;
  };
  '/api/v1/briefings/{briefingId}/due-date': {
    put: Operation<Id, never, { dueOn: string; version: number }, BriefingDetailResponse>;
  };
  '/api/v1/briefings/{briefingId}/publish': {
    post: Operation<Id, never, never, BriefingDetailResponse>;
  };
  '/api/v1/briefings/{briefingId}/recipients': {
    get: Operation<Id, RecipientListQuery, never, PageOf<BriefingRecipientResponse>>;
    post: Operation<Id, never, { employeeIds: string[] }, BriefingDetailResponse>;
  };
  '/api/v1/briefings/{briefingId}/archive': {
    post: Operation<Id, never, never, BriefingDetailResponse>;
  };
  '/api/v1/briefings/{briefingId}/remind': {
    post: Operation<Id, never, never, { notified: number }>;
  };
  '/api/v1/briefings/{briefingId}/duplicate': {
    post: Operation<Id, never, never, BriefingDetailResponse, 201>;
  };
  '/api/v1/briefings/attachments': {
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never };
      requestBody: { content: { 'multipart/form-data': { file: string } } };
      responses: {
        201: {
          headers: { [name: string]: unknown };
          content: { 'application/json': BriefingAttachmentResponse };
        };
      };
    };
  };
}

/**
 * The typed client for the briefing paths: the same client instance as `api` (same middleware and BFF base URL),
 * typed with the hand-written paths until the generated schema has them.
 */
export const briefingsApi = api as unknown as Client<BriefingPaths>;
