import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ReportPreviewPage } from '@/features/reports/Preview';
import { keyOf } from '@/features/reports/reportView';

type Params = Promise<{ report: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const key = keyOf((await params).report);
  const t = await getTranslations('reports');
  return { title: key ? t('preview.pageTitle', { report: t(`catalog.${key}.name`) }) : t('title') };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const key = keyOf((await params).report);
  if (!key) notFound();
  const query = await searchParams;
  return <ReportPreviewPage key={JSON.stringify(query)} reportKey={key} query={query} />;
}
