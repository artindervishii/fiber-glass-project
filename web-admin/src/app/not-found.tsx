import { FileQuestion } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/button/Button';
import { StateTile } from '@/components/feedback/States';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return { title: t('states.notFoundTitle') };
}

/** Any address the dashboard does not know. */
export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center bg-background-app px-16">
      <StateTile
        icon={<FileQuestion strokeWidth={1.75} />}
        title={t('states.notFoundTitle')}
        actions={
          <Button asChild variant="primary">
            <Link href="/">{t('actions.goToDashboard')}</Link>
          </Button>
        }
      >
        {t('states.notFoundBody')}
      </StateTile>
    </main>
  );
}
