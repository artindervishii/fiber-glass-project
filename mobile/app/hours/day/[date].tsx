import { Redirect, useLocalSearchParams } from 'expo-router';

import { DayDetailsScreen } from '@/features/hours/DayDetailsScreen';
import { isIsoDate } from '@/features/hours/period';

export default function DayDetailsRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  if (!isIsoDate(date)) return <Redirect href="/hours" />;
  return <DayDetailsScreen date={date} />;
}
