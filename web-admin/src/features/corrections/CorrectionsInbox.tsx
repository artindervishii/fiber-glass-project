'use client';

import { CircleCheck } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Card } from '@/components/data/Card';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Tabs } from '@/components/navigation/Tabs';
import { EmptyValue, PersonCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { EmployeeFilter, type PickedEmployee } from '@/features/audit/EmployeeFilter';
import { useFormat } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { PermissionDenied } from '@/features/shell';
import { DEFAULT_PAGE_SIZE, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  type Correction,
  type CorrectionSort,
  type CorrectionStatus,
  CORRECTION_STATUSES,
  useCorrectionCount,
  useCorrections,
  usePendingQueue,
} from './api';
import { comparisonRows } from './correctionView';
import { useCorrectionText } from './useCorrectionText';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

type View = CorrectionStatus | 'ALL';
const VIEWS: readonly View[] = [...CORRECTION_STATUSES, 'ALL'];

/** Time Corrections (08): the requests employees sent from the app, waiting ones first. */
export function CorrectionsInbox() {
  const t = useTranslations('corrections');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('corrections.read', 'TEAM') && !can('corrections.approve')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('corrections')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Inbox />;
}

function Inbox() {
  const t = useTranslations('corrections');
  const router = useRouter();
  const format = useFormat();
  const text = useCorrectionText();
  const [view, setView] = useState<View>('PENDING');
  const [teamId, setTeamId] = useState<string>();
  const [employee, setEmployee] = useState<PickedEmployee>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSort] = useState<SortState<CorrectionSort>>({ field: 'submittedAt', direction: 'asc' });

  const list = useCorrections({
    status: view === 'ALL' ? undefined : view,
    teamId,
    employeeId: employee?.id,
    page,
    size,
    sort,
  });
  const queue = usePendingQueue();
  const counts = {
    PENDING: useCorrectionCount('PENDING', teamId),
    APPROVED: useCorrectionCount('APPROVED', teamId),
    REJECTED: useCorrectionCount('REJECTED', teamId),
    CANCELLED: useCorrectionCount('CANCELLED', teamId),
  };

  const pending = counts.PENDING.data;
  const oldest = queue.data?.items[0];
  const summary =
    pending === undefined
      ? t('description')
      : pending === 0
        ? t('summaryNone')
        : oldest
          ? t('summary', { count: pending, oldest: format.dayOf(oldest.submittedAt) })
          : t('summaryCount', { count: pending });

  const filtered = Boolean(teamId || employee);
  const resetPage = () => setPage(0);

  const columns = useMemo(() => {
    const helper = dataTableColumns<Correction>();
    const span = (start: string | undefined, end: string | undefined) =>
      start || end ? `${start ? format.time(start) : '…'} – ${end ? format.time(end) : '…'}` : undefined;
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('columns.employee'),
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.employee.employeeNumber}
          />
        ),
      }),
      helper.accessor('date', {
        id: 'workDate',
        header: t('columns.day'),
        enableSorting: true,
        cell: ({ row }) => <span className="whitespace-nowrap">{format.day(row.original.date)}</span>,
      }),
      helper.display({
        id: 'recorded',
        header: t('columns.recorded'),
        cell: ({ row }) => {
          const original = row.original.original;
          const value = span(original?.startAt, original?.endAt);
          return value ? (
            <TwoLineCell
              primary={<span className="tabular-nums">{value}</span>}
              secondary={
                original?.breakMinutes !== undefined
                  ? t('breakShort', { value: format.duration(original.breakMinutes) })
                  : undefined
              }
            />
          ) : (
            <span className="text-admin-text-tertiary">{t('noEntry')}</span>
          );
        },
      }),
      helper.display({
        id: 'requested',
        header: t('columns.requested'),
        cell: ({ row }) => {
          const rows = comparisonRows(row.original);
          const changed = rows.filter((r) => r.changed);
          if (changed.length === 0) return <EmptyValue label={t('noChange')} />;
          return (
            <span className="flex flex-col">
              {changed.map((r) => (
                <span key={r.field} className="fga-body-strong whitespace-nowrap tabular-nums">
                  {t(`field.${r.field}`)}{' '}
                  {typeof r.requested === 'number'
                    ? format.duration(r.requested)
                    : r.requested
                      ? format.time(r.requested)
                      : ''}
                </span>
              ))}
            </span>
          );
        },
      }),
      helper.display({
        id: 'reason',
        header: t('columns.reason'),
        meta: { className: 'max-w-[18rem]' },
        cell: ({ row }) => (
          <TwoLineCell primary={text.reason(row.original.reasonCode)} secondary={row.original.note} />
        ),
      }),
      helper.accessor('submittedAt', {
        id: 'submittedAt',
        header: t('columns.submitted'),
        enableSorting: true,
        cell: ({ row }) => (
          <time dateTime={row.original.submittedAt} className="whitespace-nowrap">
            {format.moment(row.original.submittedAt)}
          </time>
        ),
      }),
      helper.accessor('status', {
        header: t('columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      }),
    ]);
  }, [format, t, text]);

  return (
    <PageBody>
      <PageHeader title={t('title')} description={summary} />
      <Tabs
        aria-label={t('viewsLabel')}
        value={view}
        onValueChange={(next) => {
          setView(next);
          setSort({ field: 'submittedAt', direction: next === 'PENDING' ? 'asc' : 'desc' });
          resetPage();
        }}
        items={VIEWS.map((value) => ({
          value,
          label: t(`views.${value}`),
          count: value === 'ALL' ? undefined : counts[value].data,
        }))}
      />
      <Card flush>
        <DataTable
          label={t('title')}
          // Wider than the page at 1024 px in German: scroll sideways rather than clip under a sticky header.
          stickyHeader={false}
          toolbar={
            <FilterBar
              filters={
                <>
                  <TeamFilter
                    value={teamId}
                    onChange={(next) => {
                      setTeamId(next);
                      resetPage();
                    }}
                  />
                  <EmployeeFilter
                    label={t('filters.employee')}
                    value={employee}
                    onChange={(next) => {
                      setEmployee(next);
                      resetPage();
                    }}
                  />
                </>
              }
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(row) => router.push(recordRoutes.timeCorrection(row.id) as Route)}
          sort={sort}
          onSortChange={(next) => {
            setSort(
              next && (next.field === 'submittedAt' || next.field === 'workDate')
                ? { field: next.field, direction: next.direction }
                : { field: 'submittedAt', direction: 'desc' },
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
            filtered ? (
              <NoResults
                onClear={() => {
                  setTeamId(undefined);
                  setEmployee(undefined);
                  resetPage();
                }}
              >
                {t('emptyFiltered')}
              </NoResults>
            ) : view === 'PENDING' ? (
              <EmptyState icon={<CircleCheck strokeWidth={1.75} />} title={t('emptyPendingTitle')}>
                {t('emptyPendingBody')}
              </EmptyState>
            ) : (
              <EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>
            )
          }
        />
      </Card>
    </PageBody>
  );
}
