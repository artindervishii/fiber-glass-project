import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CorrectionsTab } from '@/features/employees/profile/CorrectionsTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('corrections') };
}

export default function Page() {
  return <CorrectionsTab />;
}
