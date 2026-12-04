import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AttendanceTab } from '@/features/employees/profile/AttendanceTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('attendance') };
}

export default function Page() {
  return <AttendanceTab />;
}
