import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { visibleSections } from '@/features/settings/sections';
import { getServerAccess } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: t('title') };
}

/** Settings opens on the first section the account may use; without any, the layout explains why. */
export default async function SettingsPage() {
  const result = await getServerAccess();
  const first = result.kind === 'ok' ? visibleSections(result.access)[0] : undefined;
  if (first) redirect(first.href as Route);
  return null;
}
