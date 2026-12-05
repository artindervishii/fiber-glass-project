import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QualificationsOverview } from '@/features/qualifications/QualificationsOverview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('qualifications');
  return { title: t('title') };
}

export default function Page() {
  return <QualificationsOverview />;
}
