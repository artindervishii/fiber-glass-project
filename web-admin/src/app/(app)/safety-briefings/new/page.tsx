import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewBriefing } from '@/features/briefings/BriefingForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('briefings');
  return { title: t('form.newTitle') };
}

export default function Page() {
  return <NewBriefing />;
}
