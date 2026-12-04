import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';

import { api, unwrap } from '@/api';

import type { Announcement, AppNotification, NotificationPage } from './types';

const PAGE_SIZE = 30;
/** Pinned and unread urgent ones are a handful at most; one page covers them. */
const SHORT_LIST_SIZE = 20;

/** `unreadCount` is shared with Home's bell, `urgent` with Home's banner. */
export const notificationKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
  pinned: ['notifications', 'pinned'] as const,
  urgent: ['notifications', 'urgent'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  announcement: (id: string) => ['announcements', id] as const,
};

/** `GET /me/notifications`, newest first, page by page. */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notificationKeys.list,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/me/notifications', {
          params: { query: { page: pageParam, size: PAGE_SIZE, sort: ['createdAt,desc'] } },
        }),
      ),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
}

/** `GET /me/notifications?pinned=true`: Important announcements still pinned, for the centre's Pinned group. */
export function usePinnedNotifications() {
  return useQuery({
    queryKey: notificationKeys.pinned,
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/notifications', {
          params: { query: { pinned: true, page: 0, size: SHORT_LIST_SIZE, sort: ['createdAt,desc'] } },
        }),
      ),
  });
}

/** `GET /me/notifications?unreadOnly=true&priority=URGENT`, newest first, for Home's banner. */
export function useUnreadUrgent() {
  return useQuery({
    queryKey: notificationKeys.urgent,
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/notifications', {
          params: {
            query: {
              unreadOnly: true,
              priority: 'URGENT',
              page: 0,
              size: SHORT_LIST_SIZE,
              sort: ['createdAt,desc'],
            },
          },
        }),
      ),
  });
}

/** `GET /me/notifications/unread-count`. */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: async () => (await unwrap(api.GET('/api/v1/me/notifications/unread-count'))).count,
  });
}

/** `GET /me/announcements/{id}` (company news detail). */
export function useAnnouncement(id: string) {
  return useQuery({
    queryKey: notificationKeys.announcement(id),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/announcements/{announcementId}', { params: { path: { announcementId: id } } }),
      ),
  });
}

/** `POST /me/announcements/{id}/confirm`: "I've read it", when the office asked for it. Marks it read too. */
export function useConfirmAnnouncement(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/me/announcements/{announcementId}/confirm', {
          params: { path: { announcementId: id } },
        }),
      ),
    onSuccess: () => {
      const confirmedAt = new Date().toISOString();
      client.setQueryData<Announcement>(notificationKeys.announcement(id), (announcement) =>
        announcement && !announcement.confirmedAt ? { ...announcement, confirmedAt } : announcement,
      );
      // The server keeps the first confirmation time and marks the notification read.
      void client.invalidateQueries({ queryKey: notificationKeys.announcement(id) });
      void client.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

type ListData = InfiniteData<NotificationPage, number>;

/** Every cached copy of the notifications: the centre's pages, its Pinned group and Home's urgent banner. */
const PAGE_KEYS = [notificationKeys.pinned, notificationKeys.urgent] as const;

/** Applies `change` to every cached notification and adjusts the unread count by `countDelta`. */
function patchCache(
  client: QueryClient,
  change: (notification: AppNotification) => AppNotification,
  countDelta: (previous: number) => number,
) {
  client.setQueryData<ListData>(notificationKeys.list, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({ ...page, items: page.items.map(change) })),
        }
      : data,
  );
  for (const key of PAGE_KEYS) {
    client.setQueryData<NotificationPage>(key, (page) =>
      page ? { ...page, items: page.items.map(change) } : page,
    );
  }
  client.setQueryData<number>(notificationKeys.unreadCount, (count) =>
    count === undefined ? count : Math.max(0, countDelta(count)),
  );
}

async function snapshot(client: QueryClient) {
  await Promise.all(
    [notificationKeys.list, ...PAGE_KEYS, notificationKeys.unreadCount].map((queryKey) =>
      client.cancelQueries({ queryKey }),
    ),
  );
  return {
    list: client.getQueryData<ListData>(notificationKeys.list),
    pages: PAGE_KEYS.map((key) => client.getQueryData<NotificationPage>(key)),
    count: client.getQueryData<number>(notificationKeys.unreadCount),
  };
}

function useOptimistic<TVariables>(
  request: (variables: TVariables) => Promise<unknown>,
  apply: (client: QueryClient, variables: TVariables) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onMutate: async (variables: TVariables) => {
      const previous = await snapshot(client);
      apply(client, variables);
      return previous;
    },
    onError: (_error, _variables, previous) => {
      if (!previous) return;
      client.setQueryData(notificationKeys.list, previous.list);
      PAGE_KEYS.forEach((key, index) => client.setQueryData(key, previous.pages[index]));
      client.setQueryData(notificationKeys.unreadCount, previous.count);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: notificationKeys.unreadCount });
    },
  });
}

/** `POST /me/notifications/{id}/read`, shown at once. */
export function useMarkRead() {
  return useOptimistic(
    (id: string) =>
      unwrap(
        api.POST('/api/v1/me/notifications/{notificationId}/read', {
          params: { path: { notificationId: id } },
        }),
      ),
    (client, id) => {
      const now = new Date().toISOString();
      let changed = false;
      patchCache(
        client,
        (n) => {
          if (n.id !== id || n.readAt) return n;
          changed = true;
          return { ...n, readAt: now };
        },
        (count) => (changed ? count - 1 : count),
      );
    },
  );
}

/** `POST /me/notifications/read-all`, shown at once. */
export function useMarkAllRead() {
  return useOptimistic(
    () => unwrap(api.POST('/api/v1/me/notifications/read-all')),
    (client) => {
      const now = new Date().toISOString();
      patchCache(
        client,
        (n) => (n.readAt ? n : { ...n, readAt: now }),
        () => 0,
      );
    },
  );
}

/** Undo of "mark as read": `POST /me/notifications/{id}/unread` for each id. */
export function useMarkUnread() {
  return useOptimistic(
    (ids: readonly string[]) =>
      Promise.all(
        ids.map((id) =>
          unwrap(
            api.POST('/api/v1/me/notifications/{notificationId}/unread', {
              params: { path: { notificationId: id } },
            }),
          ),
        ),
      ),
    (client, ids) => {
      patchCache(
        client,
        (n) => {
          if (!ids.includes(n.id)) return n;
          const { readAt: _readAt, ...unread } = n;
          return unread;
        },
        (count) => count + ids.length,
      );
    },
  );
}

/** Marks one notification read outside the centre (a tapped push); failures only cost a stale dot. */
export async function markReadQuietly(client: QueryClient, id: string): Promise<void> {
  try {
    await unwrap(
      api.POST('/api/v1/me/notifications/{notificationId}/read', {
        params: { path: { notificationId: id } },
      }),
    );
  } catch (error) {
    console.warn('Marking a notification read failed', error instanceof Error ? error.name : 'unknown');
  } finally {
    void client.invalidateQueries({ queryKey: notificationKeys.all });
  }
}
