import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Briefings } from '@/features/briefings/Briefings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('briefings');
  return { title: t('title') };
}

export default function Page() {
  return <Briefings />;
}
