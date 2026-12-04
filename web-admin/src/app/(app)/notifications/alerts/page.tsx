import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SystemAlerts } from '@/features/alerts/SystemAlerts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('alerts.page');
  return { title: t('tabs.alerts') };
}

export default function Page() {
  return <SystemAlerts />;
}
