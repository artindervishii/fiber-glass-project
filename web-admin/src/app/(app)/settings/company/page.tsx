import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CompanySection } from '@/features/settings/CompanySection';
import { SettingsSectionGuard } from '@/features/settings/SettingsLayout';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: `${t('sections.company.title')} · ${t('title')}` };
}

export default function Page() {
  return (
    <SettingsSectionGuard slug="company">
      <CompanySection />
    </SettingsSectionGuard>
  );
}
