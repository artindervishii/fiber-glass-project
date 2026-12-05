import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QualificationTypes } from '@/features/qualifications/QualificationTypes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('qualifications');
  return { title: t('tabs.types') };
}

export default function Page() {
  return <QualificationTypes />;
}
