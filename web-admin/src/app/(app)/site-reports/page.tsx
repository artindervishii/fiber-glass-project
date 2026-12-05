import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteReportsPage } from '@/features/site-reports/SiteReportsPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('siteReports');
  return { title: t('title') };
}

export default function Page() {
  return <SiteReportsPage />;
}
