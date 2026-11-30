import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { isApiError, useErrorMessage } from '@/api';
import { FullScreenError } from '@/components';

export interface QueryViewProps<T> {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isError' | 'isFetching' | 'refetch'>;
  /** Placeholder while nothing is loaded (skeletons mirroring the layout). */
  loading: ReactNode;
  children: (data: T) => ReactNode;
  testID?: string;
}

/**
 * Renders cached data whenever there is some (also while refetching or after a failed refetch), the
 * placeholder on the first load, and the error screen with the server reference when nothing loaded.
 */
export function QueryView<T>({ query, loading, children, testID }: QueryViewProps<T>) {
  const message = useErrorMessage();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <FullScreenError
        body={message(query.error)}
        reference={isApiError(query.error) ? query.error.reference : null}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
        testID={testID ? `${testID}-error` : undefined}
      />
    );
  }
  return <>{loading}</>;
}
