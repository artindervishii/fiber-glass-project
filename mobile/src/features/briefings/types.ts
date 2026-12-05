/**
 * Hand-written from the phase-4 contract (§ 2) until `schema.d.ts` is regenerated from the merged backend;
 * then these become `components['schemas'][...]`.
 */
export type MyBriefingStatus = 'PENDING' | 'CONFIRMED';

export interface MyBriefingResponse {
  id: string;
  title: string;
  /** YYYY-MM-DD. */
  dueOn: string;
  status: MyBriefingStatus;
  overdue: boolean;
  confirmedAt?: string;
  publishedAt: string;
  hasQuestions: boolean;
  hasAttachment: boolean;
}

export interface MyBriefingQuestion {
  id: string;
  text: string;
  options: { id: string; text: string }[];
}

export interface MyBriefingDetailResponse extends MyBriefingResponse {
  /** Plain text: blank-line paragraphs and "- " list lines. */
  content: string;
  contactPerson: { name: string; phone?: string };
  questions: MyBriefingQuestion[];
  attachment?: { fileName: string; sizeBytes: number };
}

export interface MyBriefingsResponse {
  items: MyBriefingResponse[];
}

export interface BriefingConfirmRequest {
  answers: { questionId: string; optionId: string }[];
}
