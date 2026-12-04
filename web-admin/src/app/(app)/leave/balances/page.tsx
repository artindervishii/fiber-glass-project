import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveBalances } from '@/features/leave/LeaveBalances';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('leave');
  return { title: t('balances.title') };
}

export default function Page() {
  return <LeaveBalances />;
}
