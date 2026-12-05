import { useLocalSearchParams } from 'expo-router';

import { BriefingDetailScreen } from '@/features/briefings/BriefingDetailScreen';

export default function BriefingDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BriefingDetailScreen id={id} />;
}
