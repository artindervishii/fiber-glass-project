import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RolesSection } from '@/features/settings/RolesSection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.roles.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="roles">
      <RolesSection />
    </SettingsSectionGuard>
  );
}
