import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TeamDetail } from '@/features/teams/TeamDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teams');
  return { title: t('title') };
}

export default async function Page({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  return <TeamDetail teamId={teamId} />;
}
