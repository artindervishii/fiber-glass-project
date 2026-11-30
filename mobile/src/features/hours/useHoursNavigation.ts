import { useCallback, useState } from 'react';

import {
  canGoToNextMonth,
  canGoToNextWeek,
  monthOf,
  monthOfWeek,
  shiftMonth,
  shiftWeek,
  weekOfMonth,
  weekStartOf,
} from './period';

export type HoursMode = 'week' | 'month';

/** Week/month switch and previous/next navigation for the Hours tab. */
export function useHoursNavigation(today: Date) {
  const [mode, setModeState] = useState<HoursMode>('week');
  const [weekStart, setWeekStart] = useState(() => weekStartOf(today));
  const [month, setMonth] = useState(() => monthOf(today));

  const setMode = useCallback(
    (next: HoursMode) => {
      if (next === mode) return;
      // Keep the period in view: the week's month, or the month's current/first week.
      if (next === 'month') setMonth(monthOfWeek(weekStart));
      else setWeekStart(weekOfMonth(month, today));
      setModeState(next);
    },
    [mode, weekStart, month, today],
  );

  const canGoNext = mode === 'week' ? canGoToNextWeek(weekStart, today) : canGoToNextMonth(month, today);

  const previous = useCallback(() => {
    if (mode === 'week') setWeekStart((w) => shiftWeek(w, -1));
    else setMonth((m) => shiftMonth(m, -1));
  }, [mode]);

  const next = useCallback(() => {
    if (!canGoNext) return;
    if (mode === 'week') setWeekStart((w) => shiftWeek(w, 1));
    else setMonth((m) => shiftMonth(m, 1));
  }, [mode, canGoNext]);

  return { mode, setMode, weekStart, month, previous, next, canGoNext };
}
