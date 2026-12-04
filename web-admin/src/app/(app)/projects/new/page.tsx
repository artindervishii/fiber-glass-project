import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewProject } from '@/features/projects/NewProject';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('projects');
  return { title: t('new.title') };
}

export default function Page() {
  return <NewProject />;
}
