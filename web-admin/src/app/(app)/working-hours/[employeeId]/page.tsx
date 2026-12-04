import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TimeEntryPage } from '@/features/working-hours/TimeEntryPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('hours.page');
  return { title: t('title') };
}

export default async function Page({ params }: { params: Promise<{ employeeId: string }> }) {
  const { employeeId } = await params;
  return <TimeEntryPage employeeId={employeeId} />;
}
