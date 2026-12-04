import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmployeeOverview } from '@/features/employees/profile/EmployeeOverview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees');
  return { title: t('title') };
}

export default function Page() {
  return <EmployeeOverview />;
}
