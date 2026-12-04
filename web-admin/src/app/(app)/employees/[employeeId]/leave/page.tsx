import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveTab } from '@/features/employees/profile/LeaveTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('leave') };
}

export default function Page() {
  return <LeaveTab />;
}
