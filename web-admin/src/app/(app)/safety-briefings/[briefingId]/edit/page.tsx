import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditBriefing } from '@/features/briefings/BriefingForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('briefings');
  return { title: t('form.editTitle') };
}

export default async function Page({ params }: { params: Promise<{ briefingId: string }> }) {
  const { briefingId } = await params;
  return <EditBriefing key={briefingId} id={briefingId} />;
}
