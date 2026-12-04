import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Announcements } from '@/features/notifications/Announcements';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return { title: t('pageTitle') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const { view } = await searchParams;
  const chosen = typeof view === 'string' ? view : undefined;
  return <Announcements key={chosen ?? 'history'} view={chosen} />;
}
