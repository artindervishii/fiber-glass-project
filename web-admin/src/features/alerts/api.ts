'use client';

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type Alert = components['schemas']['AlertResponse'];
export type AlertCategory = Alert['category'];

export const ALERT_CATEGORIES: readonly AlertCategory[] = ['REQUESTS', 'ATTENDANCE', 'COMPLIANCE', 'SYSTEM'];

/** How often the bell asks for new alerts while the dashboard is open. */
const REFRESH_MS = 60_000;

export const alertKeys = {
  all: ['alerts'] as const,
  unreadCount: ['alerts', 'unread-count'] as const,
  unreadIn: (category: AlertCategory) => ['alerts', 'unread', category] as const,
  list: (category: AlertCategory | undefined, size: number) =>
    ['alerts', 'list', { category, size }] as const,
};

/** Open alerts the reader has not read: the bell's number. */
export function useUnreadAlertCount(enabled: boolean) {
  return useQuery({
    queryKey: alertKeys.unreadCount,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/alerts/unread-count', { signal })),
    select: (data) => data.count,
    enabled,
    refetchInterval: REFRESH_MS,
  });
}

/** Unread open alerts per category, counted by the backend (one small page each). */
export function useUnreadByCategory(enabled: boolean): Partial<Record<AlertCategory, number>> {
  const results = useQueries({
    queries: ALERT_CATEGORIES.map((category) => ({
      queryKey: alertKeys.unreadIn(category),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        unwrap(
          api.GET('/api/v1/alerts', {
            params: { query: { category, unreadOnly: true, includeResolved: false, page: 0, size: 1 } },
            signal,
          }),
        ),
      enabled,
    })),
  });
  const counts: Partial<Record<AlertCategory, number>> = {};
  ALERT_CATEGORIES.forEach((category, index) => {
    const total = results[index]?.data?.totalItems;
    if (total !== undefined) counts[category] = total;
  });
  return counts;
}

/** The newest alerts, read and dealt-with ones included (the backend sorts newest first). */
export function useAlertList(category: AlertCategory | undefined, size: number, enabled: boolean) {
  return useQuery({
    queryKey: alertKeys.list(category, size),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/alerts', { params: { query: { category, page: 0, size } }, signal })),
    enabled,
  });
}

/** One page of alerts for Notifications · System alerts; the previous page stays while the next one loads. */
export function useAlertPage(category: AlertCategory | undefined, page: number, size: number) {
  return useQuery({
    queryKey: [...alertKeys.all, 'page', { category, page, size }] as const,
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/alerts', { params: { query: { category, page, size } }, signal })),
    placeholderData: keepPreviousData,
  });
}

export function useMarkAlertRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) =>
      unwrap(api.POST('/api/v1/alerts/{alertId}/read', { params: { path: { alertId } } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertKeys.all }),
  });
}

/** Marks every alert of a category (or all of them) as read for the reader. */
export function useMarkAllAlertsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category: AlertCategory | undefined) =>
      unwrap(api.POST('/api/v1/alerts/read-all', { params: { query: { category } } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertKeys.all }),
  });
}
