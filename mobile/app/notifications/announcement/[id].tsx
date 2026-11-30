import { useLocalSearchParams } from 'expo-router';

import { CompanyNewsScreen } from '@/features/notifications/CompanyNewsScreen';

export default function AnnouncementRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CompanyNewsScreen id={id} />;
}
