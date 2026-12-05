import type { components } from '@/api';

type Schemas = components['schemas'];

export type MyBriefingResponse = Schemas['MyBriefingResponse'];
export type MyBriefingStatus = MyBriefingResponse['status'];
/** `content` is plain text: blank-line paragraphs and "- " / "1. " list lines. */
export type MyBriefingDetailResponse = Schemas['MyBriefingDetailResponse'];
export type MyBriefingQuestion = Schemas['MyBriefingQuestion'];
export type MyBriefingsResponse = Schemas['MyBriefingListResponse'];
export type BriefingConfirmRequest = Schemas['BriefingConfirmRequest'];
