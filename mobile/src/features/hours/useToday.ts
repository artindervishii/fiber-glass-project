import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toIsoDate } from '@/i18n/format';

/** Today's date, updated when the app returns to the foreground on a new day. Stable between days. */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      const now = new Date();
      setToday((current) => (toIsoDate(current) === toIsoDate(now) ? current : now));
    });
    return () => subscription.remove();
  }, []);
  return today;
}
