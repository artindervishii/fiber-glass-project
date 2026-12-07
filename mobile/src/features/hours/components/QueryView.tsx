import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { ApiError, isApiError, useErrorMessage } from '@/api';
import { FullScreenError } from '@/components';

export interface QueryViewProps<T> {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isError' | 'isFetching' | 'refetch'> &
    Partial<Pick<UseQueryResult<T>, 'isPlaceholderData' | 'fetchStatus'>>;
  /** Placeholder while nothing is loaded (skeletons mirroring the layout). */
  loading: ReactNode;
  children: (data: T) => ReactNode;
  testID?: string;
}

/** What a paused first load (offline, nothing cached) says: the phone has no connection. */
const OFFLINE = new ApiError({ kind: 'network' });

/**
 * Renders cached data whenever there is some (also while refetching or after a failed refetch), the
 * placeholder on the first load, and the error screen with the server reference when nothing loaded.
 * Placeholder data kept from the previous week or month is only a stand-in while the new one loads:
 * once that load fails, the error is shown instead of the other period's rows.
 * Offline with nothing cached, the first load waits for a connection: the error screen says so rather
 * than a skeleton that never ends, and Try again loads as soon as the phone is back online.
 */
export function QueryView<T>({ query, loading, children, testID }: QueryViewProps<T>) {
  const message = useErrorMessage();
  const failedWithStandIn = query.isError && query.isPlaceholderData === true;
  if (query.data !== undefined && !failedWithStandIn) return <>{children(query.data)}</>;
  const waitingOffline = !query.isError && query.fetchStatus === 'paused';
  if (query.isError || waitingOffline) {
    const error = query.isError ? query.error : OFFLINE;
    return (
      <FullScreenError
        body={message(error)}
        reference={isApiError(error) ? error.reference : null}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
        testID={testID ? `${testID}-error` : undefined}
      />
    );
  }
  return <>{loading}</>;
}
