import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ReportCatalog } from '@/features/reports/Catalog';
import { keyOf } from '@/features/reports/reportView';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports');
  return { title: t('title') };
}

/** `?template=monthly-timesheets` (the New menu's "Export timesheets") opens that report's settings. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ template?: string | string[] }>;
}) {
  const { template } = await searchParams;
  if (typeof template === 'string' && keyOf(template)) redirect(`/reports/${template}` as Route);
  return <ReportCatalog />;
}
