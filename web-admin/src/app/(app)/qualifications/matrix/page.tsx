import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { QualificationMatrix } from '@/features/qualifications/QualificationMatrix';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('qualifications');
  return { title: t('tabs.matrix') };
}

export default function Page() {
  return <QualificationMatrix />;
}
