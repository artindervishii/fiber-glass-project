import { useLocalSearchParams } from 'expo-router';

import { LeaveSubmittedScreen } from '@/features/leave/LeaveSubmittedScreen';

export default function LeaveSentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LeaveSubmittedScreen id={id} />;
}
