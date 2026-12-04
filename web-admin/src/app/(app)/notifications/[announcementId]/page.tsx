import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnnouncementPage } from '@/features/notifications/AnnouncementPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('detail.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ announcementId: string }> }) {
  const { announcementId } = await params;
  return <AnnouncementPage key={announcementId} id={announcementId} />;
}
