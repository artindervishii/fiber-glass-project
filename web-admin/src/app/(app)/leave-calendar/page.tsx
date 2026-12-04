import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveCalendar } from '@/features/leave-calendar/LeaveCalendar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('leaveCalendar');
  return { title: t('title') };
}

export default function Page() {
  return <LeaveCalendar />;
}
