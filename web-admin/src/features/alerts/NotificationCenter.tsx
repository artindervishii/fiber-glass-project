'use client';

import { BellOff } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { Counter } from '@/components/data/Counter';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Select } from '@/components/form/Select';
import { recordRoutes } from '@/lib/routes/records';
import {
  ALERT_CATEGORIES,
  type Alert,
  type AlertCategory,
  useAlertList,
  useMarkAlertRead,
  useMarkAllAlertsRead,
  useUnreadByCategory,
} from './api';
import { AlertRow } from './AlertRow';

type Tab = AlertCategory | 'ALL';

/** Alerts shown in the bell's panel; the rest are on Notifications · System alerts. */
export const CENTER_SIZE = 6;

/**
 * Dashboard · Notification center: the newest alerts by category, "Mark all as read" for the chosen category, and a
 * link to the full list. `onNavigate` closes the panel when a link is followed. The categories are a dropdown with
 * their unread counts (none shown for zero): five tabs don't fit the panel in German or Albanian.
 */
export function NotificationCenter({
  unread,
  onNavigate,
}: {
  unread: number | undefined;
  onNavigate: () => void;
}) {
  const t = useTranslations('alerts.center');
  const [tab, setTab] = useState<Tab>('ALL');
  const category = tab === 'ALL' ? undefined : tab;
  const counts = useUnreadByCategory(true);
  const list = useAlertList(category, CENTER_SIZE, true);
  const markRead = useMarkAlertRead();
  const markAll = useMarkAllAlertsRead();
  const unreadHere = category ? counts[category] : unread;

  function open(alert: Alert) {
    if (!alert.readAt) markRead.mutate(alert.id);
    onNavigate();
  }

  return (
    <div className="flex max-h-(--radix-popover-content-available-height) flex-col">
      <div className="flex flex-col gap-8 border-b border-admin-border-default px-16 py-12">
        <div className="flex items-center justify-between gap-12">
          <h2 className="fga-heading-card text-text-primary">{t('title')}</h2>
          <button
            type="button"
            disabled={!unreadHere || markAll.isPending}
            onClick={() => markAll.mutate(category, { onError: () => notify.error(t('markFailed')) })}
            className="rounded-control fga-body-default font-medium text-admin-accent-strong outline-none hover:underline focus-visible:shadow-focus-ring disabled:text-admin-text-tertiary disabled:no-underline"
          >
            {t('markAllRead')}
          </button>
        </div>
        <Select
          aria-label={t('tabsLabel')}
          value={tab}
          onValueChange={setTab}
          size="filter"
          className="w-auto min-w-menu self-start"
          options={[
            { value: 'ALL' as Tab, label: <CategoryLabel text={t('tabs.ALL')} count={unread} /> },
            ...ALERT_CATEGORIES.map((c) => ({
              value: c as Tab,
              label: <CategoryLabel text={t(`tabs.${c}`)} count={counts[c]} />,
            })),
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.isPending ? (
          <div className="flex justify-center py-32 text-admin-text-tertiary" role="status">
            <Spinner />
          </div>
        ) : list.isError ? (
          <ErrorState
            error={list.error}
            title={t('loadFailed')}
            onRetry={() => void list.refetch()}
            retrying={list.isRefetching}
          />
        ) : list.data.items.length === 0 ? (
          <EmptyState
            icon={<BellOff strokeWidth={1.75} />}
            title={category ? t('emptyCategoryTitle') : t('emptyTitle')}
          >
            {category ? t('emptyCategoryBody') : t('emptyBody')}
          </EmptyState>
        ) : (
          <ul>
            {list.data.items.map((alert) => (
              <AlertRow key={alert.id} alert={alert} onOpen={open} />
            ))}
          </ul>
        )}
      </div>
      <Link
        href={recordRoutes.systemAlerts()}
        onClick={onNavigate}
        className="flex h-40 shrink-0 items-center justify-center border-t border-admin-border-default fga-body-default font-medium text-admin-accent-strong outline-none hover:underline focus-visible:shadow-focus-ring"
      >
        {t('viewAll')}
      </Link>
    </div>
  );
}

/** A category and its unread count; nothing for zero, so the open ones stand out. */
function CategoryLabel({ text, count }: { text: string; count: number | undefined }) {
  return (
    <span className="inline-flex items-center gap-6">
      {text}
      {count ? (
        <>
          {' '}
          <Counter value={count} tone="neutral" />
        </>
      ) : null}
    </span>
  );
}
