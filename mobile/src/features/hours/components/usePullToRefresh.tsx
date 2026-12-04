import { useState } from 'react';
import { RefreshControl } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Pull-to-refresh for a detail screen: runs `refresh` (refetches) and shows the spinner until it
 * settles. Without push tokens a decision made elsewhere only shows after a refetch.
 */
export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        refresh().finally(() => setRefreshing(false));
      }}
      tintColor={theme.colors.textSecondary}
      colors={[theme.colors.textPrimary]}
      progressBackgroundColor={theme.colors.surfaceRaised}
    />
  );
}
