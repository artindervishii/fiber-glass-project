import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api, queryClient, unwrap } from '@/api';
import { onSignedOut, useCurrentUser } from '@/features/auth';
import { currentLanguage, type Language } from '@/i18n';

import { clearCachedProfile, readCachedProfile, writeCachedProfile } from './profileCache';
import type { MyProfile, NotificationPreferences } from './types';

export const profileKeys = {
  me: (userId: string | undefined) => ['me', userId] as const,
};

async function fetchProfile(userId: string): Promise<MyProfile> {
  const profile = await unwrap(api.GET('/api/v1/me'));
  await writeCachedProfile(userId, profile);
  return profile;
}

/** `GET /me`, seeded from the secure-store copy so it shows offline. */
export function useMyProfile() {
  const user = useCurrentUser();
  const client = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    readCachedProfile(userId).then(
      (cached) => {
        if (active && cached && !client.getQueryData(profileKeys.me(userId))) {
          // Older than anything fetched: the query still refetches in the background.
          client.setQueryData(profileKeys.me(userId), cached, { updatedAt: 0 });
        }
      },
      (error: unknown) => console.warn('Reading the cached profile failed', error),
    );
    return () => {
      active = false;
    };
  }, [userId, client]);

  return useQuery({
    queryKey: profileKeys.me(userId),
    queryFn: () => fetchProfile(userId as string),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
  });
}

export interface PreferencesChange {
  language?: Language;
  notificationPreferences?: NotificationPreferences;
}

/**
 * `PUT /me/preferences`. Applied optimistically to the cached profile and rolled back on failure. The
 * request always carries both fields, completed from the current profile.
 */
export function useUpdatePreferences() {
  const user = useCurrentUser();
  const client = useQueryClient();
  const key = profileKeys.me(user?.id);

  return useMutation({
    mutationFn: async (change: PreferencesChange) => {
      const profile = client.getQueryData<MyProfile>(key);
      if (!profile) throw new Error('Profile not loaded');
      return unwrap(
        api.PUT('/api/v1/me/preferences', {
          body: {
            language: change.language ?? profile.language,
            notificationPreferences: change.notificationPreferences ?? profile.notificationPreferences,
          },
        }),
      );
    },
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<MyProfile>(key);
      if (previous) {
        client.setQueryData<MyProfile>(key, {
          ...previous,
          language: change.language ?? previous.language,
          notificationPreferences: change.notificationPreferences ?? previous.notificationPreferences,
        });
      }
      return { previous };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
    },
    onSuccess: (saved) => {
      const current = client.getQueryData<MyProfile>(key);
      if (current && user) {
        const next = { ...current, ...saved };
        client.setQueryData(key, next);
        writeCachedProfile(user.id, next).catch((error: unknown) =>
          console.warn('Caching the profile failed', error),
        );
      }
    },
  });
}

/**
 * Sends the app language to the server when it changes, so push texts and e-mails follow it. Best effort:
 * offline the local choice still applies and the next change syncs it.
 */
export function syncLanguagePreference(language: Language = currentLanguage()): void {
  const users = queryClient.getQueriesData<MyProfile>({ queryKey: ['me'] });
  const entry = users.find(([, data]) => data !== undefined);
  const profile = entry?.[1];
  if (!profile || profile.language === language) return;
  unwrap(
    api.PUT('/api/v1/me/preferences', {
      body: { language, notificationPreferences: profile.notificationPreferences },
    }),
  ).then(
    (saved) => {
      if (entry) queryClient.setQueryData(entry[0], { ...profile, ...saved });
    },
    (error: unknown) => console.warn('Saving the language on the server failed', error),
  );
}

let cleanupRegistered = false;

/** Removes the cached profile whenever a session ends. Call once at startup. */
export function registerProfileCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  onSignedOut(() => {
    clearCachedProfile().catch((error: unknown) => console.warn('Clearing the cached profile failed', error));
  });
}
