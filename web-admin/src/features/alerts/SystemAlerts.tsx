'use client';

import { BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Pagination } from '@/components/table/Pagination';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import {
  ALERT_CATEGORIES,
  type Alert,
  type AlertCategory,
  useAlertPage,
  useMarkAlertRead,
  useMarkAllAlertsRead,
  useUnreadAlertCount,
  useUnreadByCategory,
} from './api';
import { AlertRow } from './AlertRow';

type Tab = AlertCategory | 'ALL';

/**
 * 12 Notifications · System alerts: every alert for the reader, newest first, by category with the unread
 * counts, "Mark all as read" for the chosen category, and pages. The drawn "When alerts are created" card is
 * left out: the backend has no alert rules to show or change.
 */
export function SystemAlerts() {
  const t = useTranslations('alerts');
  const [tab, setTab] = useState<Tab>('ALL');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const category = tab === 'ALL' ? undefined : tab;
  const unread = useUnreadAlertCount(true);
  const counts = useUnreadByCategory(true);
  const list = useAlertPage(category, page, size);
  const markRead = useMarkAlertRead();
  const markAll = useMarkAllAlertsRead();
  const unreadHere = category ? counts[category] : unread.data;

  const segment = (label: string, count: number | undefined) => (
    <>
      {label}
      {count ? (
        <>
          {' '}
          <span className="tabular-nums">{count}</span>
        </>
      ) : null}
    </>
  );

  function open(alert: Alert) {
    if (!alert.readAt) markRead.mutate(alert.id);
  }

  return (
    <Card flush aria-label={t('page.tabs.alerts')}>
      <div className="flex flex-wrap items-center justify-between gap-12 border-b border-admin-border-default px-16 py-12">
        <SegmentedControl
          aria-label={t('center.tabsLabel')}
          value={tab}
          onValueChange={(next) => {
            setTab(next);
            setPage(0);
          }}
          className="relative max-w-full overflow-x-auto"
          options={[
            { value: 'ALL' as Tab, label: segment(t('center.tabs.ALL'), unread.data) },
            ...ALERT_CATEGORIES.map((c) => ({
              value: c as Tab,
              label: segment(t(`center.tabs.${c}`), counts[c]),
            })),
          ]}
        />
        <button
          type="button"
          disabled={!unreadHere || markAll.isPending}
          onClick={() => markAll.mutate(category, { onError: () => notify.error(t('center.markFailed')) })}
          className="rounded-control fga-body-default font-medium text-admin-accent-strong outline-none hover:underline focus-visible:shadow-focus-ring disabled:text-admin-text-tertiary disabled:no-underline"
        >
          {t('center.markAllRead')}
        </button>
      </div>
      {list.isPending ? (
        <ul role="status" aria-label={t('page.loading')}>
          {Array.from({ length: 4 }, (_, index) => (
            <li
              key={index}
              className="flex items-center gap-12 border-b border-admin-border-default px-16 py-12"
            >
              <Skeleton className="size-16 shrink-0" />
              <span className="flex flex-1 flex-col gap-6">
                <Skeleton className="h-12 w-1/3" />
                <Skeleton className="h-8 w-1/2" />
              </span>
            </li>
          ))}
        </ul>
      ) : list.isError ? (
        <ErrorState
          error={list.error}
          title={t('center.loadFailed')}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={<BellOff strokeWidth={1.75} />}
          title={category ? t('center.emptyCategoryTitle') : t('center.emptyTitle')}
        >
          {category ? t('center.emptyCategoryBody') : t('center.emptyBody')}
        </EmptyState>
      ) : (
        <>
          <ul aria-busy={list.isPlaceholderData || undefined}>
            {list.data.items.map((alert) => (
              <AlertRow key={alert.id} alert={alert} onOpen={open} layout="page" />
            ))}
          </ul>
          <Pagination
            className="border-t border-admin-border-default"
            page={list.data}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setSize(next);
              setPage(0);
            }}
            itemsLabel={(total) => t('page.items', { count: total })}
          />
        </>
      )}
    </Card>
  );
}
