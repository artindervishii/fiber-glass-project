import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { isApiError } from './errors';

/**
 * A failed connection or a timeout has already waited up to the connect or request timeout, and the
 * screen shows a skeleton meanwhile: try once more, then show the error (its Retry is one tap away).
 */
const MAX_CONNECTIVITY_RETRIES = 1;
/** The server answered with a temporary failure (5xx, 408, 429): those answers come back fast. */
const MAX_SERVER_RETRIES = 2;

/** Retry only what can succeed later: connectivity problems, 5xx, 408 and 429. Never other 4xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (!isApiError(error)) return false;
  if (error.isConnectivity) return failureCount < MAX_CONNECTIVITY_RETRIES;
  const temporary =
    error.kind === 'server' || error.status === 408 || error.status === 429 || error.status >= 500;
  return temporary && failureCount < MAX_SERVER_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 24 * 60 * 60 * 1000,
        retry: shouldRetry,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
        refetchOnReconnect: true,
        refetchOnWindowFocus: true,
      },
      mutations: {
        retry: false,
        networkMode: 'always',
      },
    },
  });
}

export const queryClient = createQueryClient();

let wired = false;

/** Connects TanStack Query to NetInfo (online/offline) and AppState (refetch on foreground). Idempotent. */
export function wireQueryManagers(): void {
  if (wired) return;
  wired = true;

  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      setOnline(state.isConnected === true && state.isInternetReachable !== false);
    }),
  );

  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      handleFocus(status === 'active');
    });
    return () => subscription.remove();
  });
}
