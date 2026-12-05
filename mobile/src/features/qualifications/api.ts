import { useQuery } from '@tanstack/react-query';

import { useCurrentUser } from '@/features/auth';

import { http } from './http';
import type { MyQualificationsResponse } from './types';

export const qualificationKeys = {
  all: ['qualifications'] as const,
  mine: (userId: string | undefined) => ['qualifications', 'me', userId] as const,
};

/** `GET /me/qualifications`: the employee's own records, read-only. */
export function useMyQualifications() {
  const userId = useCurrentUser()?.id;
  return useQuery({
    queryKey: qualificationKeys.mine(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async () => (await http.get<MyQualificationsResponse>('/api/v1/me/qualifications')).items,
  });
}
