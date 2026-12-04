'use client';

import { Megaphone } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { DateRangePicker } from '@/components/date/DateRangePicker';
import type { DateRange } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/overlay/Menu';
import { EmptyValue, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { useFormat } from '@/features/reports/format';
import { useDebounced } from '@/features/search/api';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  ANNOUNCEMENT_VIEWS,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementPriority,
  type AnnouncementView,
  AUDIENCES,
  PRIORITIES,
  useAnnouncementCount,
  useAnnouncements,
} from './api';
import { PriorityBadge, useAudienceText } from './parts';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

const VIEW_PARAM: Record<AnnouncementView, string | undefined> = {
  HISTORY: undefined,
  SCHEDULED: 'scheduled',
  DRAFTS: 'drafts',
};

function viewOf(param: string | undefined): AnnouncementView {
  return ANNOUNCEMENT_VIEWS.find((view) => VIEW_PARAM[view] === param) ?? 'HISTORY';
}

/**
 * The page under Notifications > Announcements (NotificationsLayout draws the header and the tabs). `view` is
 * the `?view=` of the address: scheduled or drafts.
 */
export function Announcements({ view }: { view?: string }) {
  const can = useCan();
  const router = useRouter();
  const canPublish = can('announcements.publish');
  // Without the right to publish, the section is the alerts list only (the layout shows no tabs).
  useEffect(() => {
    if (!canPublish) router.replace(recordRoutes.systemAlerts() as Route);
  }, [canPublish, router]);
  if (!canPublish) return <Skeleton className="h-96 w-full" />;
  return <AnnouncementList initialView={viewOf(view)} />;
}

function AnnouncementList({ initialView }: { initialView: AnnouncementView }) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const audienceText = useAudienceText();
  const [view, setView] = useState<AnnouncementView>(initialView);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 250);
  const [audience, setAudience] = useState<AnnouncementAudience>();
  const [priority, setPriority] = useState<AnnouncementPriority>();
  const [period, setPeriod] = useState<DateRange>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSort] = useState<SortState<'publishedAt'>>({ field: 'publishedAt', direction: 'desc' });

  const list = useAnnouncements({
    view,
    search,
    audience,
    priority,
    from: period?.from,
    to: period?.to,
    page,
    size,
    sort,
  });
  const counts = { SCHEDULED: useAnnouncementCount('SCHEDULED'), DRAFTS: useAnnouncementCount('DRAFTS') };

  const filtered = Boolean(search || audience || priority || period);
  const resetPage = () => setPage(0);
  const clearFilters = () => {
    setText('');
    setAudience(undefined);
    setPriority(undefined);
    setPeriod(undefined);
    resetPage();
  };
  const changeView = (next: AnnouncementView) => {
    setView(next);
    resetPage();
    const param = VIEW_PARAM[next];
    router.replace((param ? `/notifications?view=${param}` : '/notifications') as Route, { scroll: false });
  };

  const columns = useMemo(() => {
    const helper = dataTableColumns<Announcement>();
    const when = (row: Announcement) =>
      row.status === 'SENT' ? row.publishedAt : row.status === 'SCHEDULED' ? row.scheduledFor : row.updatedAt;
    return helper.columns([
      helper.accessor('title', {
        header: t('columns.announcement'),
        enableSorting: false,
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="fga-body-strong">{row.original.title || t('untitled')}</span>}
            secondary={row.original.body || undefined}
          />
        ),
        meta: { className: 'w-[40%] max-w-0' },
      }),
      helper.display({
        id: 'audience',
        header: t('columns.audience'),
        cell: ({ row }) => (
          <TwoLineCell
            primary={audienceText(row.original)}
            secondary={t('recipientCount', { count: row.original.recipientCount })}
          />
        ),
        meta: { className: 'max-w-0 w-[16%]' },
      }),
      helper.accessor('priority', {
        header: t('columns.priority'),
        enableSorting: false,
        cell: ({ row }) => <PriorityBadge priority={row.original.priority} />,
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.display({
        id: 'publishedAt',
        header:
          view === 'DRAFTS'
            ? t('columns.saved')
            : view === 'SCHEDULED'
              ? t('columns.scheduled')
              : t('columns.sent'),
        enableSorting: true,
        cell: ({ row }) => {
          const at = when(row.original);
          return at ? (
            <span className="whitespace-nowrap tabular-nums">{format.moment(at)}</span>
          ) : (
            <EmptyValue label={t('notYet')} />
          );
        },
      }),
      helper.display({
        id: 'delivered',
        header: t('columns.delivered'),
        cell: ({ row }) =>
          row.original.status === 'SENT' ? (
            <span className="whitespace-nowrap tabular-nums">
              {t('ofTotal', { count: row.original.deliveredCount, total: row.original.recipientCount })}
            </span>
          ) : (
            <EmptyValue label={t('notSent')} />
          ),
        meta: { className: 'hidden desktop:table-cell' },
      }),
      helper.display({
        id: 'read',
        header: t('columns.read'),
        cell: ({ row }) =>
          row.original.status === 'SENT' ? (
            <ReadMeter read={row.original.readCount} total={row.original.recipientCount} />
          ) : (
            <EmptyValue label={t('notSent')} />
          ),
        meta: { className: 'hidden laptop:table-cell' },
      }),
      helper.accessor('status', {
        header: t('columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      }),
    ]);
  }, [audienceText, format, t, view]);

  const notAllowed = list.error instanceof ApiError && list.error.status === 403;
  if (notAllowed) {
    return <PermissionDenied area={tNav('notifications')}>{t('denied')}</PermissionDenied>;
  }

  const segment = (label: string, count: number | undefined) => (
    <>
      {label}
      {count ? <span className="text-admin-text-tertiary tabular-nums">{count}</span> : null}
    </>
  );

  return (
    <div className="flex min-w-0 flex-col gap-16">
      <SegmentedControl
        aria-label={t('viewsLabel')}
        value={view}
        onValueChange={changeView}
        className="self-start"
        options={ANNOUNCEMENT_VIEWS.map((value) => ({
          value,
          label: segment(t(`views.${value}`), value === 'HISTORY' ? undefined : counts[value].data),
        }))}
      />
      <Card flush>
        <DataTable
          label={t(`views.${view}`)}
          toolbar={
            <FilterBar
              search={{
                value: text,
                onValueChange: (next) => {
                  setText(next);
                  resetPage();
                },
                label: t('filters.search'),
              }}
              filters={
                <>
                  <ChoiceFilter
                    label={t('filters.audience')}
                    value={audience}
                    options={AUDIENCES}
                    optionLabel={(value) => t(`filters.audiences.${value}`)}
                    onChange={(next) => {
                      setAudience(next);
                      resetPage();
                    }}
                  />
                  <ChoiceFilter
                    label={t('filters.priority')}
                    value={priority}
                    options={PRIORITIES}
                    optionLabel={(value) => t(`priority.${value}`)}
                    onChange={(next) => {
                      setPriority(next);
                      resetPage();
                    }}
                  />
                  <DateRangePicker
                    aria-label={t('filters.period')}
                    value={period}
                    onValueChange={(next) => {
                      setPeriod(next);
                      resetPage();
                    }}
                    size="filter"
                  />
                  {period ? (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setPeriod(undefined);
                        resetPage();
                      }}
                    >
                      {t('filters.anyTime')}
                    </Button>
                  ) : null}
                </>
              }
              onClearAll={filtered ? clearFilters : undefined}
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(row) => router.push(`/notifications/${row.id}` as Route)}
          sort={sort}
          onSortChange={(next) => {
            setSort({ field: 'publishedAt', direction: next?.direction ?? 'desc' });
            resetPage();
          }}
          page={list.data}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setSize(next);
            resetPage();
          }}
          itemsLabel={(total) => t('items', { count: total })}
          loadingLabel={t('loading')}
          fetching={list.isFetching && list.isPlaceholderData}
          empty={
            filtered ? (
              <NoResults onClear={clearFilters}>{t('emptyFiltered')}</NoResults>
            ) : (
              <EmptyState
                icon={<Megaphone strokeWidth={1.75} />}
                title={t(`empty.${view}.title`)}
                actions={
                  <Button asChild variant="primary">
                    <Link href={recordRoutes.newAnnouncement() as Route}>{t('newAnnouncement')}</Link>
                  </Button>
                }
              >
                {t(`empty.${view}.body`)}
              </EmptyState>
            )
          }
        />
      </Card>
    </div>
  );
}

/** "39 of 48" over a thin bar, both from the backend's counts. */
function ReadMeter({ read, total }: { read: number; total: number }) {
  const t = useTranslations('notifications');
  const ratio = total > 0 ? Math.min(1, read / total) : 0;
  const label = t('ofTotal', { count: read, total });
  return (
    <span className="flex min-w-24 flex-col gap-4">
      <span className="whitespace-nowrap tabular-nums">{label}</span>
      <span
        role="meter"
        aria-label={t('columns.read')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={read}
        aria-valuetext={label}
        className="h-4 w-full overflow-hidden rounded-full bg-surface-sunken"
      >
        <span className="block h-full rounded-full bg-action-primary" style={{ width: `${ratio * 100}%` }} />
      </span>
    </span>
  );
}

function ChoiceFilter<V extends string>({
  label,
  value,
  options,
  optionLabel,
  onChange,
}: {
  label: string;
  value: V | undefined;
  options: readonly V[];
  optionLabel: (value: V) => string;
  onChange: (value: V | undefined) => void;
}) {
  return (
    <span className="inline-flex">
      <Menu>
        <MenuTrigger asChild>
          <FilterChip label={label} value={value ? optionLabel(value) : undefined} />
        </MenuTrigger>
        <MenuContent align="start" label={label}>
          <MenuRadioGroup
            value={value ?? ''}
            onValueChange={(next) => onChange(options.find((option) => option === next))}
          >
            {options.map((option) => (
              <MenuRadioItem key={option} value={option}>
                {optionLabel(option)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      {value ? <FilterChipClear label={label} onClear={() => onChange(undefined)} /> : null}
    </span>
  );
}
