import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteReportPage } from '@/features/site-reports/SiteReportPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('siteReports');
  return { title: t('detail.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  return <SiteReportPage key={reportId} id={reportId} />;
}
