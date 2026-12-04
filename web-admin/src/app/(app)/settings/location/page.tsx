import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LocationSection } from '@/features/settings/LocationSection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.location.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="location">
      <LocationSection />
    </SettingsSectionGuard>
  );
}
