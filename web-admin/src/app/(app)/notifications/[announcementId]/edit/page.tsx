import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditAnnouncement } from '@/features/notifications/Compose';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('compose.editTitle') };
}

export default async function Page({ params }: { params: Promise<{ announcementId: string }> }) {
  const { announcementId } = await params;
  return <EditAnnouncement key={announcementId} id={announcementId} />;
}
