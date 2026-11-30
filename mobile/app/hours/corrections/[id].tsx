import { useLocalSearchParams } from 'expo-router';

import { CorrectionStatusScreen } from '@/features/corrections/CorrectionStatusScreen';

export default function CorrectionStatusRoute() {
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>();
  return <CorrectionStatusScreen id={id} sent={sent === '1'} />;
}
