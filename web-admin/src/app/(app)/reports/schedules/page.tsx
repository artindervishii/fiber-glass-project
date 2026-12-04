import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ScheduleList } from '@/features/reports/Schedules';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports');
  return { title: t('tabs.schedules') };
}

export default function Page() {
  return <ScheduleList />;
}
