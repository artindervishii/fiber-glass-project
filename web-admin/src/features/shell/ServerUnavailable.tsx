'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { ErrorState } from '@/components/feedback/States';
import { ApiError } from '@/lib/api/errors';

/** The dashboard could not load the account (backend down or failing): full-page error with Try again. */
export function ServerUnavailable({ reference }: { reference?: string }) {
  const t = useTranslations('shell');
  const router = useRouter();
  const [retrying, startTransition] = useTransition();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background-app px-16">
      <ErrorState
        error={new ApiError({ kind: 'server', status: 503, reference })}
        title={t('unavailable.title')}
        description={t('unavailable.body')}
        onRetry={() => startTransition(() => router.refresh())}
        retrying={retrying}
      />
    </main>
  );
}
