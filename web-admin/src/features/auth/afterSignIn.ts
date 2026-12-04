'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/useLanguage';
import { useCallback } from 'react';
import { isLocale } from '@/i18n/config';
import { AUTH_ROUTES, safeNextPath, withNext } from '@/lib/auth/routes';
import type { SignInResult } from '@/lib/auth/types';
import { storeLocale } from '@/lib/preferences/client';

/**
 * Where a finished password (or code) step leads: choosing a new password comes first, then setting up
 * two-step sign-in, then the page the user wanted. The backend enforces the same order.
 */
export function pathAfterSignIn(
  result: Pick<SignInResult, 'mustChangePassword' | 'mfaSetupRequired'>,
  next: string | null | undefined,
): string {
  if (result.mustChangePassword) return withNext(AUTH_ROUTES.changePassword, next);
  if (result.mfaSetupRequired) return withNext(AUTH_ROUTES.twoStepSetup, next);
  return safeNextPath(next);
}

/** Opens the next page after sign-in, in the account's language, with nothing cached from before. */
export function useFinishSignIn(next: string | undefined): (result: SignInResult) => void {
  const router = useRouter();
  const locale = useLanguage();
  const queryClient = useQueryClient();
  return useCallback(
    (result: SignInResult) => {
      if (isLocale(result.language) && result.language !== locale) storeLocale(result.language);
      queryClient.clear();
      router.replace(pathAfterSignIn(result, next) as Route);
      router.refresh();
    },
    [locale, next, queryClient, router],
  );
}

/** Continues to the page the user wanted once a restricted session has been refreshed into a full one. */
export function useContinueToNext(next: string | undefined): () => void {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    router.replace(safeNextPath(next) as Route);
    router.refresh();
  }, [next, queryClient, router]);
}
