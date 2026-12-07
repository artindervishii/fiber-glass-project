import { useQuery } from '@tanstack/react-query';

import { api, publicApi, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { currentLanguage } from '@/i18n';

export type PasswordPolicy = components['schemas']['PasswordPolicyResponse'];

/**
 * Used until the policy has loaded (or when it can't be reached). The server's minimum is never below 8
 * (Settings › Security) and its maximum is 64, so this never blocks a password the server would accept;
 * the server still checks every rule and answers with field errors.
 */
export const FALLBACK_PASSWORD_POLICY: Pick<PasswordPolicy, 'minLength' | 'maxLength'> = {
  minLength: 8,
  maxLength: 64,
};

export const passwordPolicyKey = ['auth', 'passwordPolicy'] as const;

/** The company's rules for a new password (public, so it works during the forced change too). */
export function usePasswordPolicy({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: passwordPolicyKey,
    queryFn: () => unwrap(publicApi.GET('/api/v1/auth/password/policy')),
    staleTime: 10 * 60_000,
    enabled,
  });
}

/**
 * Asks the server to email a reset link. The server answers 202 whether or not the account exists or has an
 * email, so the caller shows the same text in every case. The link opens the dashboard's reset page.
 */
export async function requestPasswordReset(login: string): Promise<void> {
  await unwrap(
    publicApi.POST('/api/v1/auth/password/forgot', {
      body: { login: login.trim(), language: currentLanguage() },
    }),
  );
}

/** Changes the signed-in user's own password. Other sessions end; this one stays. */
export async function changeOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
  await unwrap(api.POST('/api/v1/auth/password', { body: { currentPassword, newPassword } }));
}
