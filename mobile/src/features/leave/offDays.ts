import { useMemo, useState } from 'react';

import { useTimesheetMonth } from '@/features/hours/api';
import { monthOf } from '@/features/hours/period';
import type { TimesheetDaySummary } from '@/features/hours/types';

const NO_DAYS: ReadonlySet<string> = new Set();

/**
 * Days the date sheet greys out (leave/date-picker): days off in the employee's work schedule and
 * public holidays, exactly as the month timesheet marks them. Nothing here assumes Saturday and Sunday.
 */
export function offDaysOf(
  days: readonly Pick<TimesheetDaySummary, 'date' | 'dayType'>[],
): ReadonlySet<string> {
  return new Set(days.filter((day) => day.dayType !== 'WORKDAY').map((day) => day.date));
}

/**
 * Off days of the month the date sheet shows. The sheet reports its month through `onMonthChange`;
 * nothing is loaded while it is closed.
 */
export function useSheetOffDays(open: boolean) {
  const [month, setMonth] = useState<string | null>(null);
  const query = useTimesheetMonth(month ?? '', { enabled: open && month !== null });
  const days = query.data?.days;
  const offDays = useMemo(() => (days ? offDaysOf(days) : NO_DAYS), [days]);
  return { offDays, onMonthChange: (first: Date) => setMonth(monthOf(first)) };
}
