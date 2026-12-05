import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmployeeQualificationsTab } from '@/features/qualifications/EmployeeQualificationsTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('qualifications') };
}

export default function Page() {
  return <EmployeeQualificationsTab />;
}
