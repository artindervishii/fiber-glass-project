'use client';

import { Plus } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/button/Button';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { TabLinks } from '@/components/navigation/Tabs';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { QualificationDialog } from './QualificationDialog';
import { qualificationRoutes } from './routes';

/** Whether the account may open the qualification pages (UI only; the backend checks every request). */
export function useCanSeeQualifications(): boolean {
  const can = useCan();
  return can('qualifications.read', 'TEAM') || can('qualifications.manage');
}

/**
 * Qualifications: the section header with "Add qualification", and the tabs Overview · Matrix · Types (types
 * only with `qualifications.manage`) around the tab pages.
 */
export function QualificationsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('qualifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const pathname = usePathname();
  const canSee = useCanSeeQualifications();
  const canManage = can('qualifications.manage');
  const [adding, setAdding] = useState(false);

  if (!canSee) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('qualifications')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }

  const onMatrix = pathname === qualificationRoutes.matrix();
  const onTypes = pathname === qualificationRoutes.types();
  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          canManage ? (
            <Button
              variant="primary"
              size="large"
              icon={<Plus strokeWidth={1.75} />}
              onClick={() => setAdding(true)}
            >
              {t('actions.addQualification')}
            </Button>
          ) : undefined
        }
      />
      <TabLinks
        aria-label={t('tabsLabel')}
        items={[
          { href: qualificationRoutes.overview(), label: t('tabs.overview'), active: !onMatrix && !onTypes },
          { href: qualificationRoutes.matrix(), label: t('tabs.matrix'), active: onMatrix },
          ...(canManage
            ? [{ href: qualificationRoutes.types(), label: t('tabs.types'), active: onTypes }]
            : []),
        ]}
      />
      {children}
      <QualificationDialog open={adding} onOpenChange={setAdding} />
    </PageBody>
  );
}
