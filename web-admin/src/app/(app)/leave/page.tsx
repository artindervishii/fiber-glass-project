import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveRequests } from '@/features/leave/LeaveRequests';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('leave');
  return { title: t('title') };
}

export default function Page() {
  return <LeaveRequests />;
}
