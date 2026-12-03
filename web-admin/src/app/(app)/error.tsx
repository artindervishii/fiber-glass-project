'use client';

import { ErrorState } from '@/components/feedback/States';
import { PageBody } from '@/components/navigation/PageHeader';

/**
 * A dashboard page failed while rendering. The shell stays; the page shows the error state with Try again.
 * The error's message is never shown.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageBody>
      <ErrorState error={error} onRetry={reset} className="mx-auto my-48" />
    </PageBody>
  );
}
