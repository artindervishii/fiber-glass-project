import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HoursTab } from '@/features/employees/profile/HoursTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('hours') };
}

export default function Page() {
  return <HoursTab />;
}
