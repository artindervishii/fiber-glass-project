import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ExportHistory } from '@/features/reports/ExportHistory';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports');
  return { title: t('tabs.exports') };
}

export default function Page() {
  return <ExportHistory />;
}
