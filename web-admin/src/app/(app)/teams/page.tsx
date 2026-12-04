import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeamsList } from '@/features/teams/TeamsList';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teams');
  return { title: t('title') };
}

export default function Page() {
  return <TeamsList />;
}
