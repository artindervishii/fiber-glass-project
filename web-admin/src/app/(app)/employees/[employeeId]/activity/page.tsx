import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ActivityTab } from '@/features/employees/profile/ActivityTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('activity') };
}

export default function Page() {
  return <ActivityTab />;
}
