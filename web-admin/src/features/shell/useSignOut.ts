'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { notify } from '@/components/feedback/Toaster';

/** Signs out through the dashboard server (backend logout, cookies cleared) and opens the sign-in page. */
export function useSignOut(): { signOut: () => Promise<void>; pending: boolean } {
  const t = useTranslations('shell');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  const signOut = useCallback(async () => {
    setPending(true);
    const ok = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).then(
      (response) => response.ok,
      () => false,
    );
    if (!ok) {
      setPending(false);
      notify.error(t('account.signOutFailed'));
      return;
    }
    queryClient.clear();
    router.replace('/sign-in');
    router.refresh();
  }, [queryClient, router, t]);

  return { signOut, pending };
}
