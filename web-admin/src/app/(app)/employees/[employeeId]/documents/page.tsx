import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DocumentsTab } from '@/features/employees/profile/DocumentsTab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees.profile.tabs');
  return { title: t('documents') };
}

export default function Page() {
  return <DocumentsTab />;
}
