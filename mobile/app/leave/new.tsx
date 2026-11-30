import { useLocalSearchParams } from 'expo-router';

import { isIsoDate } from '@/features/hours/period';
import { NewLeaveRequestScreen } from '@/features/leave/NewLeaveRequestScreen';
import { isLeaveType } from '@/features/leave/types';

/** New leave request. Optional params: `type` (ANNUAL|SICK|UNPAID|OTHER), `from` and `to` (YYYY-MM-DD). */
export default function NewLeaveRoute() {
  const { type, from, to } = useLocalSearchParams<{ type?: string; from?: string; to?: string }>();
  return (
    <NewLeaveRequestScreen
      initialType={isLeaveType(type) ? type : 'ANNUAL'}
      initialFrom={isIsoDate(from) ? from : null}
      initialTo={isIsoDate(to) ? to : null}
    />
  );
}
