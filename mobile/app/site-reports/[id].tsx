import { useLocalSearchParams } from 'expo-router';

import { SiteReportEditorScreen } from '@/features/site-reports/SiteReportEditorScreen';

export default function SiteReportEditorRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SiteReportEditorScreen id={id} />;
}
