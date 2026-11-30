import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useCurrentUser } from '@/features/auth';

import { getPushPermission, requestPushPermission, type PushPermission } from './push';

/** Current notification permission, refreshed when the app returns to the foreground. */
export function usePushPermission() {
  const user = useCurrentUser();
  const [state, setState] = useState<{ status: PushPermission; canAskAgain: boolean } | null>(null);

  const refresh = useCallback(() => {
    getPushPermission().then(setState, (error: unknown) =>
      console.warn('Reading notification permission failed', error instanceof Error ? error.name : 'unknown'),
    );
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const request = useCallback(async () => {
    if (!user) return false;
    const granted = await requestPushPermission(user.id);
    refresh();
    return granted;
  }, [user, refresh]);

  return { status: state?.status ?? null, canAskAgain: state?.canAskAgain ?? false, request };
}
