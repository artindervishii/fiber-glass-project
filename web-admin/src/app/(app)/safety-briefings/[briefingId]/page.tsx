import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { BriefingPage } from '@/features/briefings/BriefingPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('briefings');
  return { title: t('detail.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ briefingId: string }> }) {
  const { briefingId } = await params;
  return <BriefingPage key={briefingId} id={briefingId} />;
}
