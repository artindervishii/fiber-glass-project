import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useCurrentUser } from '@/features/auth';
import { http } from '@/features/qualifications/http';

import { openProtectedFile } from './protectedFile';
import type {
  BriefingConfirmRequest,
  MyBriefingDetailResponse,
  MyBriefingResponse,
  MyBriefingsResponse,
} from './types';

export const briefingKeys = {
  all: ['briefings'] as const,
  list: (userId: string | undefined) => ['briefings', 'me', userId, 'list'] as const,
  detail: (userId: string | undefined, id: string) => ['briefings', 'me', userId, 'detail', id] as const,
};

/** `GET /me/briefings`: every briefing addressed to the employee, pending ones first by due date. */
export function useMyBriefings() {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: briefingKeys.list(userId),
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async () => (await http.get<MyBriefingsResponse>('/api/v1/me/briefings')).items,
  });
}

/** `GET /me/briefings/{id}` (only a recipient; `NOT_FOUND` otherwise). */
export function useBriefing(id: string) {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: briefingKeys.detail(userId, id),
    enabled: Boolean(userId && id),
    staleTime: 60_000,
    queryFn: () => http.get<MyBriefingDetailResponse>(`/api/v1/me/briefings/${encodeURIComponent(id)}`),
  });
}

/**
 * `POST /me/briefings/{id}/confirm`. Wrong answers come back as `VALIDATION_FAILED` with one
 * `answers.<questionId>` / `INCORRECT` field error per question; confirming twice is harmless.
 */
export function useConfirmBriefing(id: string) {
  const userId = useCurrentUser()?.id;
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: BriefingConfirmRequest) =>
      http.post<MyBriefingDetailResponse>(`/api/v1/me/briefings/${encodeURIComponent(id)}/confirm`, request),
    onSuccess: (confirmed) => {
      client.setQueryData(briefingKeys.detail(userId, id), confirmed);
      client.setQueryData<MyBriefingResponse[]>(briefingKeys.list(userId), (list) =>
        list?.map((item) =>
          item.id === id
            ? {
                ...item,
                status: confirmed.status,
                overdue: confirmed.overdue,
                ...(confirmed.confirmedAt ? { confirmedAt: confirmed.confirmedAt } : {}),
              }
            : item,
        ),
      );
      void client.invalidateQueries({ queryKey: briefingKeys.list(userId) });
    },
  });
}

/** Opens the briefing's PDF (`GET /me/briefings/{id}/attachment`, recipients only, audited). */
export function openBriefingAttachment(id: string, fileName: string): Promise<void> {
  return openProtectedFile({
    path: `/api/v1/me/briefings/${encodeURIComponent(id)}/attachment`,
    fileName,
    mimeType: 'application/pdf',
  });
}
