'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type SearchResult = components['schemas']['SearchResult'];
export type SearchGroup = components['schemas']['SearchGroup'];
export type RecentEntry = components['schemas']['RecentSearchEntry'];
export type ResultType = SearchResult['type'];

/** The backend searches from two characters on. */
export const MIN_QUERY_LENGTH = 2;
/** Hits per type in the dialog. */
const HITS_PER_TYPE = 5;
const DEBOUNCE_MS = 200;

const recentKey = ['search', 'recent'] as const;

/** The value after it stopped changing for a moment, so typing doesn't send a request per key. */
export function useDebounced<T>(value: T, delay = DEBOUNCE_MS): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** Records matching the query, grouped by type; the previous answer stays while the next one loads. */
export function useRecordSearch(query: string, includeArchived: boolean) {
  const q = query.trim();
  return useQuery({
    queryKey: ['search', 'records', { q, includeArchived }],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/search', {
          params: { query: { q, limit: HITS_PER_TYPE, includeArchived } },
          signal,
        }),
      ),
    enabled: q.length >= MIN_QUERY_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

export function useRecentSearches(enabled: boolean) {
  return useQuery({
    queryKey: recentKey,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/search/recent', { signal })),
    select: (data) => data.items,
    enabled,
  });
}

/** Remembers an opened record (or a search text) at the top of the reader's recent searches. */
export function useRememberSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: components['schemas']['AddRecentSearchRequest']) =>
      unwrap(api.POST('/api/v1/search/recent', { body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: recentKey }),
  });
}
