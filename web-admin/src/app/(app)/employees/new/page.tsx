import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AddEmployee } from '@/features/employees/AddEmployee';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees');
  return { title: t('add') };
}

export default function Page() {
  return <AddEmployee />;
}
