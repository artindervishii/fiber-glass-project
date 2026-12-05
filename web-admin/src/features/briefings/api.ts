'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

type Schemas = components['schemas'];
export type Briefing = Schemas['BriefingDetailResponse'];
export type BriefingSummary = Schemas['BriefingSummaryResponse'];
export type BriefingRequest = Schemas['BriefingRequest'];
export type BriefingQuestion = Schemas['BriefingQuestion'];
export type BriefingQuestionRequest = Schemas['BriefingQuestionRequest'];
export type Recipient = Schemas['BriefingRecipientResponse'];
export type BriefingStatus = Briefing['status'];
export type BriefingAudienceType = Briefing['audienceType'];
export type BriefingRecipientStatus = Recipient['status'];

export const BRIEFING_STATUSES: readonly BriefingStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
export const RECIPIENT_STATUSES: readonly BriefingRecipientStatus[] = ['PENDING', 'CONFIRMED'];

/** A PDF of at most 10 MB, as the attachment endpoint takes it. */
export const ATTACHMENT_ACCEPT = 'application/pdf';
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export interface BriefingListQuery {
  status?: BriefingStatus;
  q?: string;
  overdueOnly: boolean;
  page: number;
  size: number;
}

export interface RecipientQuery {
  status?: BriefingRecipientStatus;
  teamId?: string;
  overdueOnly: boolean;
  q?: string;
  page: number;
  size: number;
}

export const briefingKeys = {
  all: ['briefings'] as const,
  list: (query: BriefingListQuery) => ['briefings', 'list', query] as const,
  count: (status: BriefingStatus) => ['briefings', 'count', status] as const,
  one: (id: string) => ['briefings', 'one', id] as const,
  recipients: (id: string, query: RecipientQuery) => ['briefings', 'recipients', id, query] as const,
};

export function useBriefings(query: BriefingListQuery) {
  return useQuery({
    queryKey: briefingKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/briefings', {
          params: {
            query: {
              ...(query.status ? { status: query.status } : {}),
              ...(query.q ? { q: query.q } : {}),
              ...(query.overdueOnly ? { overdueOnly: true } : {}),
              page: query.page,
              size: query.size,
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useBriefing(id: string | undefined) {
  return useQuery({
    queryKey: briefingKeys.one(id ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/briefings/{briefingId}', { params: { path: { briefingId: id ?? '' } }, signal }),
      ),
    enabled: Boolean(id),
  });
}

export function useRecipients(id: string, query: RecipientQuery, enabled = true) {
  return useQuery({
    queryKey: briefingKeys.recipients(id, query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/briefings/{briefingId}/recipients', {
          params: {
            path: { briefingId: id },
            query: {
              ...(query.status ? { status: query.status } : {}),
              ...(query.teamId ? { teamId: query.teamId } : {}),
              ...(query.overdueOnly ? { overdueOnly: true } : {}),
              ...(query.q ? { q: query.q } : {}),
              page: query.page,
              size: query.size,
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Stores a changed briefing in the cache and marks every list and count as stale. */
function useSettle() {
  const queryClient = useQueryClient();
  return (saved: Briefing) => {
    queryClient.setQueryData(briefingKeys.one(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: briefingKeys.all });
  };
}

export type SaveBriefing =
  { kind: 'create'; body: BriefingRequest } | { kind: 'update'; id: string; body: BriefingRequest };

export function useSaveBriefing() {
  const settle = useSettle();
  return useMutation({
    mutationFn: (save: SaveBriefing) =>
      save.kind === 'create'
        ? unwrap(api.POST('/api/v1/briefings', { body: save.body }))
        : unwrap(
            api.PUT('/api/v1/briefings/{briefingId}', {
              params: { path: { briefingId: save.id } },
              body: save.body,
            }),
          ),
    onSuccess: settle,
  });
}

type Action = 'publish' | 'archive' | 'duplicate';

/** Publish a draft, archive a briefing, or copy it into a new draft. */
export function useBriefingAction(action: Action) {
  const settle = useSettle();
  return useMutation({
    mutationFn: (id: string) => {
      const params = { params: { path: { briefingId: id } } };
      if (action === 'publish') return unwrap(api.POST('/api/v1/briefings/{briefingId}/publish', params));
      if (action === 'archive') return unwrap(api.POST('/api/v1/briefings/{briefingId}/archive', params));
      return unwrap(api.POST('/api/v1/briefings/{briefingId}/duplicate', params));
    },
    onSuccess: settle,
  });
}

export function useChangeDueDate(id: string) {
  const settle = useSettle();
  return useMutation({
    mutationFn: (body: { dueOn: string; version: number }) =>
      unwrap(
        api.PUT('/api/v1/briefings/{briefingId}/due-date', { params: { path: { briefingId: id } }, body }),
      ),
    onSuccess: settle,
  });
}

export function useAddRecipients(id: string) {
  const settle = useSettle();
  return useMutation({
    mutationFn: (employeeIds: string[]) =>
      unwrap(
        api.POST('/api/v1/briefings/{briefingId}/recipients', {
          params: { path: { briefingId: id } },
          body: { employeeIds },
        }),
      ),
    onSuccess: settle,
  });
}

export function useRemind(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(api.POST('/api/v1/briefings/{briefingId}/remind', { params: { path: { briefingId: id } } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: briefingKeys.one(id) }),
  });
}

/** Uploads the PDF attachment; the briefing then points at it with `attachmentDocumentId`. */
export function useUploadAttachment() {
  return useMutation({
    mutationFn: (file: File) =>
      unwrap(
        api.POST('/api/v1/briefings/attachments', {
          // The contract types the binary part as a string; the browser sends the File as multipart.
          body: { file: file as unknown as string },
          bodySerializer: () => {
            const form = new FormData();
            form.append('file', file);
            return form;
          },
        }),
      ),
  });
}

/** Backend paths of the files a briefing offers, downloaded through the dashboard server. */
export const briefingFiles = {
  attachment: (id: string) => `/api/v1/briefings/${encodeURIComponent(id)}/attachment`,
  proof: (id: string, format: 'PDF' | 'CSV') =>
    `/api/v1/briefings/${encodeURIComponent(id)}/proof?format=${format}`,
};
