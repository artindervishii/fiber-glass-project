import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SecuritySection } from '@/features/settings/SecuritySection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.security.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="security">
      <SecuritySection />
    </SettingsSectionGuard>
  );
}
