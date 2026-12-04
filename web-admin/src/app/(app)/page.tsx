import type { Metadata } from 'next';
import { getFormatter, getNow, getTimeZone, getTranslations } from 'next-intl/server';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { DashboardHome } from '@/features/dashboard/DashboardHome';
import { dayPart, isoWeek } from '@/features/shell/greeting';
import { getServerAccess, getServerProfile } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('shell');
  return { title: t('nav.dashboard') };
}

const ANONYMOUS = {
  morning: 'anonymousMorning',
  afternoon: 'anonymousAfternoon',
  evening: 'anonymousEvening',
} as const;

/** Dashboard start page: the greeting with today's date and week, then what needs acting on today. */
export default async function DashboardPage() {
  const t = await getTranslations('dashboard');
  const format = await getFormatter();
  const now = await getNow();
  const timeZone = await getTimeZone();
  const access = await getServerAccess();
  const profile = access.kind === 'ok' ? await getServerProfile(access.access.employeeId) : undefined;
  const part = dayPart(now, timeZone);
  const title = profile
    ? t(`greeting.${part}`, { name: profile.firstName })
    : t(`greeting.${ANONYMOUS[part]}`);
  const date = format.dateTime(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <PageBody>
      <PageHeader title={title} description={t('today', { date, week: isoWeek(now, timeZone) })} />
      <DashboardHome />
    </PageBody>
  );
}
