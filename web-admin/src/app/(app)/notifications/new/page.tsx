import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewAnnouncement } from '@/features/notifications/Compose';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('compose.newTitle') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  const source = typeof from === 'string' ? from : undefined;
  return <NewAnnouncement key={source ?? 'new'} from={source} />;
}
