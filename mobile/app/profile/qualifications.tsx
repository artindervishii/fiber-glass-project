import { useLocalSearchParams } from 'expo-router';

import { QualificationsScreen } from '@/features/qualifications/QualificationsScreen';

export default function QualificationsRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <QualificationsScreen openId={typeof id === 'string' ? id : undefined} />;
}
