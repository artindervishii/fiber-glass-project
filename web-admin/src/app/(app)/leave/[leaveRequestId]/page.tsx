import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveRequestPage } from '@/features/leave/LeaveRequestPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('leave');
  return { title: t('detail.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ leaveRequestId: string }> }) {
  const { leaveRequestId } = await params;
  return <LeaveRequestPage key={leaveRequestId} id={leaveRequestId} />;
}
