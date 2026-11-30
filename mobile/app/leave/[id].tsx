import { useLocalSearchParams } from 'expo-router';

import { LeaveDetailsScreen } from '@/features/leave/LeaveDetailsScreen';

export default function LeaveDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LeaveDetailsScreen id={id} />;
}
