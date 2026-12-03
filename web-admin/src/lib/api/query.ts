import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

/** Retries only failures that may pass on a second try: connectivity, 5xx, 408 and 429. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof ApiError)) return false;
  if (error.isConnectivity) return true;
  return error.status >= 500 || error.status === 408 || error.status === 429;
}

export interface QueryClientHandlers {
  /** The dashboard server could not refresh the session (401 through the BFF). */
  onSessionEnded: () => void;
  /** The account must choose a new password before anything else. */
  onPasswordChangeRequired: () => void;
  /** The company requires two-step sign-in for this account and it is not set up yet. */
  onMfaSetupRequired: () => void;
}

function handleGlobalError(error: unknown, handlers: QueryClientHandlers) {
  if (!(error instanceof ApiError)) return;
  if (error.isSessionEnded) handlers.onSessionEnded();
  else if (error.code === 'AUTH_PASSWORD_CHANGE_REQUIRED') handlers.onPasswordChangeRequired();
  else if (error.code === 'AUTH_MFA_SETUP_REQUIRED') handlers.onMfaSetupRequired();
}

export function createQueryClient(handlers: QueryClientHandlers): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: (error) => handleGlobalError(error, handlers) }),
    mutationCache: new MutationCache({ onError: (error) => handleGlobalError(error, handlers) }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  });
}
