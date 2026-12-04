import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { WorkingTimeSection } from '@/features/settings/WorkingTimeSection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.working-time.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="working-time">
      <WorkingTimeSection />
    </SettingsSectionGuard>
  );
}
