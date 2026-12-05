import { useCallback, useState } from 'react';
import type { ImageURISource } from 'react-native';

import { getApiBaseUrl } from '@/api';
import { useSessionStore } from '@/features/auth';
import { accessToken } from '@/features/leave/certificates/uploader';

import { photoContentPath } from '../api';

/**
 * Image sources for a report's photos, sent with the signed-in user's token (the photos are only served
 * through the authorised endpoint). `retry` gets a fresh token after an image fails, e.g. once it expired.
 */
export function usePhotoSources(reportId: string) {
  const token = useSessionStore((s) => s.accessToken);
  const [attempt, setAttempt] = useState(0);
  const base = getApiBaseUrl();

  const source = useCallback(
    (photoId: string): ImageURISource | null => {
      if (!base || !token) return null;
      return {
        uri: `${base}${photoContentPath(reportId, photoId)}`,
        headers: { Authorization: `Bearer ${token}` },
        // A failed load is tried again with the new token instead of the cached failure.
        cache: attempt > 0 ? 'reload' : 'default',
      };
    },
    [base, token, reportId, attempt],
  );

  const retry = useCallback(() => {
    accessToken()
      .then(() => setAttempt((value) => value + 1))
      .catch((error: unknown) =>
        console.warn(
          'Refreshing the token for photos failed',
          error instanceof Error ? error.name : 'unknown',
        ),
      );
  }, []);

  return { source, retry, attempt };
}
