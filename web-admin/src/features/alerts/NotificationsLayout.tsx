'use client';

import { Megaphone } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { TabLinks } from '@/components/navigation/Tabs';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useUnreadAlertCount } from './api';

/**
 * 12 Notifications: the section header and the tabs Announcements · System alerts around the two tab pages.
 * Composing an announcement and an announcement's own page have their own header, so other paths under
 * /notifications render as they are. Without announcements.publish there is only the alerts list: no tabs and
 * no "New announcement".
 */
export function NotificationsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('alerts.page');
  const pathname = usePathname();
  const canPublish = useCan()('announcements.publish');
  const unread = useUnreadAlertCount(true);

  const onAnnouncements = pathname === recordRoutes.announcements();
  const onAlerts = pathname === recordRoutes.systemAlerts();
  if (!onAnnouncements && !onAlerts) return children;

  return (
    <PageBody>
      <PageHeader
        title={canPublish ? t('title') : t('titleAlertsOnly')}
        description={canPublish ? t('description') : t('descriptionAlertsOnly')}
        actions={
          canPublish ? (
            <Button asChild variant="primary">
              <Link href={recordRoutes.newAnnouncement()}>
                <Megaphone aria-hidden strokeWidth={1.75} />
                {t('newAnnouncement')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {canPublish ? (
        <TabLinks
          aria-label={t('tabsLabel')}
          items={[
            { href: recordRoutes.announcements(), label: t('tabs.announcements'), active: onAnnouncements },
            {
              href: recordRoutes.systemAlerts(),
              label: t('tabs.alerts'),
              count: unread.data || undefined,
              active: onAlerts,
            },
          ]}
        />
      ) : null}
      {children}
    </PageBody>
  );
}
