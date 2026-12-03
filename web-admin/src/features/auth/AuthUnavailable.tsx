'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { ErrorState } from '@/components/feedback/States';
import { ApiError } from '@/lib/api/errors';
import { AuthCard } from './AuthCard';

/** A sign-in step that needs the backend could not reach it: the error state inside the card, with Try again. */
export function AuthUnavailable({ reference }: { reference?: string }) {
  const t = useTranslations('shell');
  const router = useRouter();
  const [retrying, startTransition] = useTransition();
  return (
    <AuthCard>
      <ErrorState
        error={new ApiError({ kind: 'server', status: 503, reference })}
        title={t('unavailable.title')}
        description={t('unavailable.body')}
        onRetry={() => startTransition(() => router.refresh())}
        retrying={retrying}
      />
    </AuthCard>
  );
}
