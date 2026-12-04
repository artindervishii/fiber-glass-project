import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LeaveSection } from '@/features/settings/LeaveSection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.leave.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="leave">
      <LeaveSection />
    </SettingsSectionGuard>
  );
}
