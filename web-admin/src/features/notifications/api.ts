'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import type { SortState } from '@/lib/api/pagination';

export type Announcement = components['schemas']['PublishedAnnouncementResponse'];
export type AnnouncementStatus = Announcement['status'];
export type AnnouncementPriority = Announcement['priority'];
export type AnnouncementAudience = Announcement['audience'];
export type CreateAnnouncement = components['schemas']['CreateAnnouncementRequest'];
export type UpdateAnnouncement = components['schemas']['UpdateAnnouncementRequest'];
export type AudienceRequest = components['schemas']['AnnouncementAudienceRequest'];
export type AudiencePreview = components['schemas']['AnnouncementAudiencePreview'];
export type Recipient = components['schemas']['AnnouncementRecipientResponse'];
export type RecipientStatus = Recipient['status'];
export type Reminder = components['schemas']['AnnouncementReminderResponse'];

export const PRIORITIES: readonly AnnouncementPriority[] = ['NORMAL', 'IMPORTANT', 'URGENT'];
export const AUDIENCES: readonly AnnouncementAudience[] = ['ALL', 'TEAMS', 'EMPLOYEES'];

/**
 * The three lists of the drawing, as the backend defines them: the history holds what was sent and what is
 * scheduled, the other two one status each.
 */
export type AnnouncementView = 'HISTORY' | 'SCHEDULED' | 'DRAFTS';
export const ANNOUNCEMENT_VIEWS: readonly AnnouncementView[] = ['HISTORY', 'SCHEDULED', 'DRAFTS'];
export const VIEW_STATUSES: Record<AnnouncementView, AnnouncementStatus[]> = {
  HISTORY: ['SENT', 'SCHEDULED'],
  SCHEDULED: ['SCHEDULED'],
  DRAFTS: ['DRAFT'],
};

/** The recipient filters of the sent page, each a set of the backend's recipient statuses. */
export type RecipientFilter = 'ALL' | 'NOT_READ' | 'READ' | 'NOT_CONFIRMED' | 'NOT_DELIVERED';
export const RECIPIENT_STATUSES: Record<RecipientFilter, RecipientStatus[] | undefined> = {
  ALL: undefined,
  NOT_READ: ['WAITING', 'DELIVERED'],
  READ: ['READ', 'CONFIRMED'],
  NOT_CONFIRMED: ['WAITING', 'DELIVERED', 'READ'],
  NOT_DELIVERED: ['WAITING'],
};

export interface AnnouncementQuery {
  view: AnnouncementView;
  search?: string;
  audience?: AnnouncementAudience;
  priority?: AnnouncementPriority;
  from?: string;
  to?: string;
  page: number;
  size: number;
  sort: SortState<'publishedAt'>;
}

export const announcementKeys = {
  all: ['announcements'] as const,
  list: (query: AnnouncementQuery) => ['announcements', 'list', query] as const,
  count: (view: AnnouncementView) => ['announcements', 'count', view] as const,
  one: (id: string) => ['announcements', 'one', id] as const,
  recipients: (id: string, filter: RecipientFilter, teamId: string | undefined, page: number, size: number) =>
    ['announcements', 'recipients', id, filter, teamId, page, size] as const,
  recipientCount: (id: string, filter: RecipientFilter) =>
    ['announcements', 'recipientCount', id, filter] as const,
  audience: (request: AudienceRequest) => ['announcements', 'audience', request] as const,
  employees: (search: string) => ['announcements', 'employees', search] as const,
};

/** Active employees by name, employee number or email, to add to an audience one by one. */
export function useEmployeeChoices(search: string) {
  return useQuery({
    queryKey: announcementKeys.employees(search),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { search, active: true, page: 0, size: 8, sort: ['lastName,asc'] } },
          signal,
        }),
      ),
    enabled: search.length >= 2,
  });
}

export function useAnnouncements(query: AnnouncementQuery) {
  return useQuery({
    queryKey: announcementKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/announcements', {
          params: {
            query: {
              status: VIEW_STATUSES[query.view],
              search: query.search || undefined,
              audience: query.audience,
              priority: query.priority,
              from: query.from,
              to: query.to,
              page: query.page,
              size: query.size,
              sort: [`${query.sort.field},${query.sort.direction}`],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** How many announcements a view holds (its `totalItems`), for the view switch. */
export function useAnnouncementCount(view: AnnouncementView, enabled = true) {
  return useQuery({
    queryKey: announcementKeys.count(view),
    queryFn: async ({ signal }) => {
      const result = await unwrap(
        api.GET('/api/v1/announcements', {
          params: { query: { status: VIEW_STATUSES[view], page: 0, size: 1 } },
          signal,
        }),
      );
      return result.totalItems;
    },
    enabled,
  });
}

export function useAnnouncement(id: string | undefined) {
  return useQuery({
    queryKey: announcementKeys.one(id ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/announcements/{announcementId}', {
          params: { path: { announcementId: id ?? '' } },
          signal,
        }),
      ),
    enabled: Boolean(id),
  });
}

export function useRecipients(
  id: string,
  filter: RecipientFilter,
  teamId: string | undefined,
  page: number,
  size: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: announcementKeys.recipients(id, filter, teamId, page, size),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/announcements/{announcementId}/recipients', {
          params: {
            path: { announcementId: id },
            query: { status: RECIPIENT_STATUSES[filter], teamId, page, size },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** How many recipients a filter holds (its `totalItems`), for the filter's label. */
export function useRecipientCount(id: string, filter: RecipientFilter, enabled: boolean) {
  return useQuery({
    queryKey: announcementKeys.recipientCount(id, filter),
    queryFn: async ({ signal }) => {
      const result = await unwrap(
        api.GET('/api/v1/announcements/{announcementId}/recipients', {
          params: {
            path: { announcementId: id },
            query: { status: RECIPIENT_STATUSES[filter], page: 0, size: 1 },
          },
          signal,
        }),
      );
      return result.totalItems;
    },
    enabled,
  });
}

/**
 * Who an audience would reach if it were sent now. A team or employee audience with nobody chosen yet is not
 * asked for: there is nothing to count.
 */
export function useAudiencePreview(request: AudienceRequest) {
  const chosen =
    request.audience === 'ALL' ||
    (request.audience === 'TEAMS' && (request.teamIds?.length ?? 0) > 0) ||
    (request.audience === 'EMPLOYEES' && (request.employeeIds?.length ?? 0) > 0);
  return useQuery({
    queryKey: announcementKeys.audience(request),
    queryFn: ({ signal }) =>
      unwrap(api.POST('/api/v1/announcements/audience-preview', { body: request, signal })),
    enabled: chosen,
  });
}

export type SaveAnnouncement =
  { kind: 'create'; body: CreateAnnouncement } | { kind: 'update'; id: string; body: UpdateAnnouncement };

/** Sends, schedules or saves a new announcement, or changes a draft or scheduled one. */
export function useSaveAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveAnnouncement) =>
      save.kind === 'create'
        ? unwrap(api.POST('/api/v1/announcements', { body: save.body }))
        : unwrap(
            api.PUT('/api/v1/announcements/{announcementId}', {
              params: { path: { announcementId: save.id } },
              body: save.body,
            }),
          ),
    onSuccess: (saved) => {
      queryClient.setQueryData(announcementKeys.one(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: announcementKeys.all });
    },
  });
}

/** A scheduled announcement goes back to the drafts. */
export function useCancelAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.POST('/api/v1/announcements/{announcementId}/cancel', {
          params: { path: { announcementId: id } },
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(announcementKeys.one(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: announcementKeys.all });
    },
  });
}

export function useDeleteAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/api/v1/announcements/{announcementId}', {
          params: { path: { announcementId: id } },
        }),
      ),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: announcementKeys.one(id) });
      void queryClient.invalidateQueries({ queryKey: announcementKeys.all });
    },
  });
}

export function useSendReminder(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/announcements/{announcementId}/reminders', {
          params: { path: { announcementId: id } },
        }),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: announcementKeys.one(id) }),
  });
}
