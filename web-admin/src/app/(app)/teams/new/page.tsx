import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeamsList } from '@/features/teams/TeamsList';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teams.form');
  return { title: t('createTitle') };
}

/** The New menu's "Team": the list with the Create team drawer open over it. */
export default function Page() {
  return <TeamsList creating />;
}
