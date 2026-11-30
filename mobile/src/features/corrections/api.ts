import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { timesheetKeys } from '@/features/hours/api';

import type { CreateCorrection, TimeCorrection } from './types';

export const correctionKeys = {
  all: ['corrections'] as const,
  detail: (id: string) => ['corrections', 'detail', id] as const,
};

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
