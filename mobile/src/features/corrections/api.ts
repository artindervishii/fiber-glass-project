import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { api, unwrap } from '@/api';
import { timesheetKeys } from '@/features/hours/api';

import type { CreateCorrection, TimeCorrection } from './types';

export const correctionKeys = {
  all: ['corrections'] as const,
  detail: (id: string) => ['corrections', 'detail', id] as const,
  preview: (body: CreateCorrection) => ['corrections', 'preview', body] as const,
};

const PREVIEW_DEBOUNCE_MS = 400;

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * `POST /me/time-corrections/preview`: the day's worked minutes if the correction were approved, from
 * the same calculation as the approval. Asked for while the form is valid, a moment after typing
 * stops; paused while offline (TanStack's online mode), so the screen hides the line then.
 */
export function useCorrectionPreview(body: CreateCorrection | null) {
  const key = JSON.stringify(body);
  const debouncedKey = useDebounced(key, PREVIEW_DEBOUNCE_MS);
  const settled = debouncedKey === key ? body : null;
  return useQuery({
    queryKey: settled ? correctionKeys.preview(settled) : ['corrections', 'preview', 'none'],
    queryFn: () =>
      unwrap(api.POST('/api/v1/me/time-corrections/preview', { body: settled as CreateCorrection })),
    enabled: settled !== null,
    staleTime: 60_000,
    retry: false,
  });
}

/** `GET /me/time-corrections/{id}`. */
export function useCorrection(id: string | undefined) {
  return useQuery({
    queryKey: correctionKeys.detail(id ?? ''),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/me/time-corrections/{correctionId}', {
          params: { path: { correctionId: id as string } },
        }),
      ),
    enabled: Boolean(id),
  });
}

/**
 * `POST /me/time-corrections`. On success the new request is cached for the result screen and every
 * timesheet is refetched (the day now shows "Correction pending").
 */
export function useCreateCorrection() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCorrection) => unwrap(api.POST('/api/v1/me/time-corrections', { body })),
    onSuccess: (created: TimeCorrection) => {
      client.setQueryData(correctionKeys.detail(created.id), created);
      void client.invalidateQueries({ queryKey: timesheetKeys.all });
    },
  });
}

/** `POST /me/time-corrections/{id}/cancel`. */
export function useCancelCorrection() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.POST('/api/v1/me/time-corrections/{correctionId}/cancel', {
          params: { path: { correctionId: id } },
        }),
      ),
    onSuccess: (updated: TimeCorrection) => {
      client.setQueryData(correctionKeys.detail(updated.id), updated);
      void client.invalidateQueries({ queryKey: timesheetKeys.all });
    },
  });
}
