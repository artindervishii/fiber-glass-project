'use client';

import { Archive, FolderOpen, Plus, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Tabs } from '@/components/navigation/Tabs';
import { MenuItem } from '@/components/overlay/Menu';
import { EmptyValue, NumberCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  type Project,
  PROJECT_STATUSES,
  type ProjectSort,
  type ProjectStatus,
  useProjectCount,
  useProjects,
} from './api';
import { useMayReadProjects } from './access';
import { ArchiveProjectDialog, RestoreProjectDialog } from './dialogs';
import { useTimeline } from './useTimeline';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

type View = ProjectStatus | 'ALL';
const VIEWS: readonly View[] = ['ALL', ...PROJECT_STATUSES];
const SORTS: readonly ProjectSort[] = ['name', 'startsOn'];

/** Projects & Job Sites · Directory (11). */
export function ProjectsDirectory() {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  if (!useMayReadProjects()) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Directory />;
}

function Directory() {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const timeline = useTimeline();
  const can = useCan();
  const canManage = can('projects.manage');
  const [view, setView] = useState<View>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSort] = useState<SortState<ProjectSort>>({ field: 'name', direction: 'asc' });
  const [archiving, setArchiving] = useState<Project>();
  const [restoring, setRestoring] = useState<Project>();

  // Stable: DataTable rebuilds its columns, and so every cell, when the row menu changes.
  const rowActions = useCallback(
    (row: Project) => (
      <>
        <MenuItem
          icon={<FolderOpen aria-hidden strokeWidth={1.75} />}
          onSelect={() => router.push(recordRoutes.project(row.id))}
        >
          {t('actions.open')}
        </MenuItem>
        {canManage && row.status !== 'ARCHIVED' ? (
          <MenuItem icon={<Archive aria-hidden strokeWidth={1.75} />} onSelect={() => setArchiving(row)}>
            {t('actions.archive')}
          </MenuItem>
        ) : null}
        {canManage && row.status === 'ARCHIVED' ? (
          <MenuItem icon={<RotateCcw aria-hidden strokeWidth={1.75} />} onSelect={() => setRestoring(row)}>
            {t('actions.restore')}
          </MenuItem>
        ) : null}
      </>
    ),
    [canManage, router, t],
  );

  const term = search.trim();
  const list = useProjects({
    status: view === 'ALL' ? undefined : view,
    search: term,
    page,
    size,
    sort,
  });
  const counts = {
    ALL: useProjectCount(undefined, undefined),
    ACTIVE: useProjectCount('ACTIVE', undefined),
    PLANNED: useProjectCount('PLANNED', undefined),
    COMPLETED: useProjectCount('COMPLETED', undefined),
    ARCHIVED: useProjectCount('ARCHIVED', undefined),
  };
  const summary = (['ACTIVE', 'PLANNED', 'COMPLETED'] as const)
    .filter((status) => counts[status].data !== undefined)
    .map((status) => t(`summary.${status}`, { count: counts[status].data ?? 0 }))
    .join(' · ');

  const columns = useMemo(() => {
    const helper = dataTableColumns<Project>();
    return helper.columns([
      helper.accessor('name', {
        id: 'name',
        header: t('columns.project'),
        enableSorting: true,
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="fga-body-strong text-text-primary">{row.original.name}</span>}
            secondary={row.original.code}
          />
        ),
      }),
      helper.accessor('clientName', {
        header: t('columns.client'),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.clientName ? (
            <span className="line-clamp-2">{row.original.clientName}</span>
          ) : (
            <EmptyValue label={t('noClient')} />
          ),
      }),
      helper.accessor('jobSiteCount', {
        header: t('columns.sites'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{row.original.jobSiteCount}</NumberCell>,
      }),
      helper.accessor('startsOn', {
        id: 'startsOn',
        header: t('columns.timeline'),
        enableSorting: true,
        cell: ({ row }) => {
          const text = timeline(row.original);
          return text ? (
            <TwoLineCell
              primary={<span className="whitespace-nowrap">{text.primary}</span>}
              secondary={text.secondary}
            />
          ) : (
            <EmptyValue label={t('noDates')} />
          );
        },
      }),
      helper.accessor('status', {
        header: t('columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      }),
    ]);
  }, [t, timeline]);

  const notAllowed = list.error instanceof ApiError && list.error.status === 403;
  if (notAllowed) {
    return (
      <PageBody>
        <PageHeader title={t('title')} />
        <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }

  const resetPage = () => setPage(0);
  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={summary || undefined}
        actions={
          canManage ? (
            <Button asChild variant="primary" size="large">
              <Link href={'/projects/new' as Route}>
                <Plus aria-hidden strokeWidth={1.75} />
                {t('newProject')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs
        aria-label={t('viewsLabel')}
        value={view}
        onValueChange={(next) => {
          setView(next);
          resetPage();
        }}
        items={VIEWS.map((value) => ({ value, label: t(`views.${value}`), count: counts[value].data }))}
      />
      <Card flush>
        <DataTable
          label={t('title')}
          toolbar={
            <FilterBar
              search={{
                value: search,
                onValueChange: (next) => {
                  setSearch(next);
                  resetPage();
                },
                label: t('searchLabel'),
                placeholder: t('searchPlaceholder'),
              }}
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(row) => router.push(recordRoutes.project(row.id))}
          rowActions={rowActions}
          sort={sort}
          onSortChange={(next) => {
            const field = SORTS.find((candidate) => candidate === next?.field);
            setSort(
              field && next ? { field, direction: next.direction } : { field: 'name', direction: 'asc' },
            );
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
            term ? (
              <NoResults onClear={() => setSearch('')}>{t('emptySearch', { term })}</NoResults>
            ) : view === 'ALL' ? (
              <EmptyState
                title={t('emptyTitle')}
                actions={
                  canManage ? (
                    <Button asChild variant="primary">
                      <Link href={'/projects/new' as Route}>{t('newProject')}</Link>
                    </Button>
                  ) : undefined
                }
              >
                {t('emptyBody')}
              </EmptyState>
            ) : (
              <EmptyState title={t('emptyViewTitle', { status: t(`status.${view}`) })}>
                {t('emptyViewBody')}
              </EmptyState>
            )
          }
        />
      </Card>
      {archiving ? (
        <ArchiveProjectDialog project={archiving} onClose={() => setArchiving(undefined)} />
      ) : null}
      {restoring ? (
        <RestoreProjectDialog project={restoring} onClose={() => setRestoring(undefined)} />
      ) : null}
    </PageBody>
  );
}
