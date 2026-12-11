'use client';

import { CalendarDays, CircleCheck, Lock, Paperclip, Scale } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { DateRangePicker } from '@/components/date/DateRangePicker';
import { type DateRange, isIsoDate, todayIn } from '@/components/date/dates';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { Badge, StatusBadge } from '@/components/feedback/StatusBadge';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Tabs } from '@/components/navigation/Tabs';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/overlay/Menu';
import { EmptyValue, NumberCell, PersonCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { EmployeeFilter, type PickedEmployee } from '@/features/audit/EmployeeFilter';
import { useQueryParams } from '@/features/employees/useQueryParams';
import { useFormat } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE, fromSortParam, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import {
  LEAVE_STATUSES,
  LEAVE_TYPES,
  type LeaveRequest,
  type LeaveSort,
  type LeaveStatus,
  type LeaveType,
  useEmployeeName,
  useLeaveCount,
  useLeaveRequests,
  useOverview,
  usePendingLeaveQueue,
} from './api';
import { LEAVE_TYPE_TONE } from './leaveView';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

type View = LeaveStatus | 'ALL';
const VIEWS: readonly View[] = [...LEAVE_STATUSES, 'ALL'];
const SORT_FIELDS: readonly LeaveSort[] = ['submittedAt', 'startDate'];

/** Waiting requests oldest first, so the longest wait is on top; decided ones newest first. */
function defaultSort(view: View): SortState<LeaveSort> {
  return { field: 'submittedAt', direction: view === 'PENDING' ? 'asc' : 'desc' };
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** Leave Management (09): requests from the mobile app, waiting ones first, with the leave counts of today. */
export function LeaveRequests() {
  const t = useTranslations('leave');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('leave.read', 'TEAM') && !can('leave.approve') && !can('leave.balances.manage')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('leave')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Requests />;
}

function Requests() {
  const t = useTranslations('leave');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const can = useCan();
  const canRead = can('leave.read', 'TEAM');
  const canMedical = can('documents.medical.read');
  const today = todayIn(useTimeZone() ?? 'Europe/Berlin');
  // The view, filters, page and sort live in the address, so Back, reload and shared links show the same list.
  const params = useQueryParams();
  const view = oneOf(params.get('view'), VIEWS) ?? 'PENDING';
  const teamId = params.get('team');
  const type = oneOf(params.get('type'), LEAVE_TYPES);
  const from = params.get('from');
  const to = params.get('to');
  const period: DateRange | undefined =
    from && to && isIsoDate(from) && isIsoDate(to) && from <= to ? { from, to } : undefined;
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const sort = fromSortParam(params.get('sort'), SORT_FIELDS) ?? defaultSort(view);
  // The address keeps only the employee's ID: the name comes from the pick, or is looked up after a reload.
  const employeeId = params.get('employee');
  const [picked, setPicked] = useState<PickedEmployee>();
  const lookedUp = useEmployeeName(employeeId && picked?.id !== employeeId ? employeeId : undefined);
  const employee: PickedEmployee | undefined = employeeId
    ? { id: employeeId, name: picked?.id === employeeId ? picked.name : (lookedUp.data ?? '') }
    : undefined;
  /** Changes filters and starts again on the first page. */
  const setFilter = (changes: Record<string, string | number | undefined>) =>
    params.set({ ...changes, page: undefined });

  const list = useLeaveRequests({
    status: view === 'ALL' ? undefined : view,
    type,
    teamId,
    employeeId: employee?.id,
    from: period?.from,
    to: period?.to,
    page,
    size,
    sort,
  });
  const queue = usePendingLeaveQueue();
  const overview = useOverview(canRead);
  const counts = {
    PENDING: useLeaveCount('PENDING', teamId),
    APPROVED: useLeaveCount('APPROVED', teamId),
    REJECTED: useLeaveCount('REJECTED', teamId),
    CANCELLED: useLeaveCount('CANCELLED', teamId),
  };
  const pending = counts.PENDING.data;
  const oldest = queue.data?.items[0];
  const leave = overview.data?.leave;

  const filtered = Boolean(teamId || employee || type || period);
  const clearFilters = () =>
    setFilter({ team: undefined, employee: undefined, type: undefined, from: undefined, to: undefined });

  const columns = useMemo(() => {
    const helper = dataTableColumns<LeaveRequest>();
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
      helper.accessor('type', {
        header: t('columns.type'),
        enableSorting: false,
        cell: ({ row }) => (
          <Badge tone={LEAVE_TYPE_TONE[row.original.type]}>{t(`type.${row.original.type}`)}</Badge>
        ),
      }),
      helper.accessor('startDate', {
        id: 'startDate',
        header: t('columns.dates'),
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">
            {format.range(row.original.startDate, row.original.endDate)}
          </span>
        ),
      }),
      helper.accessor('workingDays', {
        header: t('columns.days'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.unpaidDays > 0 ? (
            <TwoLineCell
              primary={<NumberCell>{row.original.workingDays}</NumberCell>}
              secondary={t('unpaidDays', { count: row.original.unpaidDays })}
            />
          ) : (
            <NumberCell>{row.original.workingDays}</NumberCell>
          ),
      }),
      helper.display({
        id: 'certificate',
        header: t('columns.certificate'),
        cell: ({ row }) => {
          const request = row.original;
          if (request.type !== 'SICK') return <EmptyValue label={t('certificate.notNeeded')} />;
          if (!canMedical) {
            return (
              <span className="inline-flex items-center gap-4 fga-caption text-admin-text-tertiary">
                <Lock aria-hidden className="size-12" strokeWidth={1.75} />
                {t('certificate.restrictedShort')}
              </span>
            );
          }
          if (request.documents.length > 0) {
            return (
              <Badge tone="neutral" icon={Paperclip}>
                {t('certificate.attached')}
              </Badge>
            );
          }
          if (!request.certificateRequired) return <EmptyValue label={t('certificate.notRequired')} />;
          const due = request.certificateDueOn;
          // A date that has passed reads as overdue; nothing else changes when it passes.
          const overdue = due !== undefined && due < today;
          return (
            <span
              className={cn('fga-caption', overdue ? 'text-status-danger-text' : 'text-status-warning-text')}
            >
              {due
                ? t(overdue ? 'certificate.overdueSince' : 'certificate.dueOn', { date: format.day(due) })
                : t('certificate.missing')}
            </span>
          );
        },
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
  }, [canMedical, format, t, today]);

  const notAllowed = list.error instanceof ApiError && list.error.status === 403;
  if (notAllowed) {
    return (
      <PageBody>
        <PageHeader title={t('title')} />
        <PermissionDenied area={tNav('leave')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          canRead ? (
            <>
              <Button asChild size="large">
                <Link href={'/leave/balances' as Route}>
                  <Scale aria-hidden strokeWidth={1.75} />
                  {t('balancesLink')}
                </Link>
              </Button>
              <Button asChild size="large">
                <Link href={'/leave-calendar' as Route}>
                  <CalendarDays aria-hidden strokeWidth={1.75} />
                  {t('calendarLink')}
                </Link>
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="grid gap-12 tablet:grid-cols-3">
        <StatCard
          label={t('tiles.waiting')}
          value={pending ?? '–'}
          loading={counts.PENDING.isPending}
          caption={
            oldest
              ? t('tiles.oldest', { day: format.dayOf(oldest.submittedAt) })
              : pending === 0
                ? t('tiles.nothingWaiting')
                : undefined
          }
        />
        {canRead && !overview.isError ? (
          <>
            <StatCard
              label={t('tiles.awayToday')}
              value={leave?.onLeaveToday ?? '–'}
              loading={overview.isPending}
              caption={t('tiles.awayTodayCaption')}
            />
            <StatCard
              label={t('tiles.nextWeek')}
              value={leave?.onLeaveNext7Days ?? '–'}
              loading={overview.isPending}
              caption={t('tiles.nextWeekCaption')}
            />
          </>
        ) : null}
      </div>
      <Tabs
        aria-label={t('viewsLabel')}
        value={view}
        onValueChange={(next) => setFilter({ view: next === 'PENDING' ? undefined : next, sort: undefined })}
        items={VIEWS.map((value) => ({
          value,
          label: t(`views.${value}`),
          count: value === 'ALL' ? undefined : counts[value].data,
        }))}
      />
      <Card flush>
        <DataTable
          label={t('title')}
          toolbar={
            <FilterBar
              filters={
                <>
                  <EmployeeFilter
                    label={t('filters.employee')}
                    value={employee}
                    onChange={(next) => {
                      setPicked(next);
                      setFilter({ employee: next?.id });
                    }}
                  />
                  <TeamFilter value={teamId} onChange={(next) => setFilter({ team: next })} />
                  <TypeFilter value={type} onChange={(next) => setFilter({ type: next })} />
                  <DateRangePicker
                    aria-label={t('filters.period')}
                    value={period}
                    onValueChange={(next) => setFilter({ from: next?.from, to: next?.to })}
                    size="filter"
                  />
                  {period ? (
                    <Button variant="ghost" onClick={() => setFilter({ from: undefined, to: undefined })}>
                      {t('filters.anyTime')}
                    </Button>
                  ) : null}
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
          onRowClick={(row) => router.push(recordRoutes.leaveRequest(row.id) as Route)}
          sort={sort}
          onSortChange={(next) => {
            const chosen: SortState<LeaveSort> =
              next && (next.field === 'submittedAt' || next.field === 'startDate')
                ? { field: next.field, direction: next.direction }
                : { field: 'submittedAt', direction: 'desc' };
            const fallback = defaultSort(view);
            setFilter({
              sort:
                chosen.field === fallback.field && chosen.direction === fallback.direction
                  ? undefined
                  : `${chosen.field},${chosen.direction}`,
            });
          }}
          page={list.data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
          itemsLabel={(total) => t('items', { count: total })}
          loadingLabel={t('loading')}
          fetching={list.isFetching && list.isPlaceholderData}
          empty={
            filtered ? (
              <NoResults onClear={clearFilters}>{t('emptyFiltered')}</NoResults>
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

function TypeFilter({
  value,
  onChange,
}: {
  value: LeaveType | undefined;
  onChange: (type: LeaveType | undefined) => void;
}) {
  const t = useTranslations('leave');
  const label = t('filters.type');
  return (
    <span className="inline-flex">
      <Menu>
        <MenuTrigger asChild>
          <FilterChip label={label} value={value ? t(`type.${value}`) : undefined} />
        </MenuTrigger>
        <MenuContent align="start" label={label}>
          <MenuRadioGroup
            value={value ?? ''}
            onValueChange={(next) => onChange((next || undefined) as LeaveType | undefined)}
          >
            {LEAVE_TYPES.map((option) => (
              <MenuRadioItem key={option} value={option}>
                {t(`type.${option}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      {value ? <FilterChipClear label={label} onClear={() => onChange(undefined)} /> : null}
    </span>
  );
}
