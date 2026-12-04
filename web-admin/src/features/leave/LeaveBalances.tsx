'use client';

import { CalendarCheck2, Scale } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Select } from '@/components/form/Select';
import { Textarea } from '@/components/form/Textarea';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Dialog } from '@/components/overlay/Dialog';
import { NumberCell, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { useFormat } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { useDebounced } from '@/features/search/api';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { DEFAULT_PAGE_SIZE, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import {
  type BalanceSort,
  type LeaveBalanceRow,
  useAdjustBalance,
  useBalanceAdjustments,
  useLeaveBalances,
} from './api';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

/** Longest reason the backend accepts for an adjustment. */
const REASON_MAX = 500;
const DAYS_MAX = 366;

/** Leave balances (09): annual leave per employee for a year, and adjusting a balance with a reason. */
export function LeaveBalances() {
  const t = useTranslations('leave');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('leave.read', 'TEAM')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('leave')}>{t('balances.denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Balances />;
}

function Balances() {
  const t = useTranslations('leave');
  const format = useFormat();
  const can = useCan();
  const timeZone = useTimeZone() ?? 'UTC';
  const thisYear = Number(todayIn(timeZone).slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [teamId, setTeamId] = useState<string>();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search.trim(), 300);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSort] = useState<SortState<BalanceSort>>({ field: 'lastName', direction: 'asc' });
  const [adjusting, setAdjusting] = useState<LeaveBalanceRow>();
  const canAdjust = can('leave.balances.manage');

  const list = useLeaveBalances({ year, teamId, search: debounced, page, size, sort });
  const filtered = Boolean(teamId || debounced);
  const resetPage = () => setPage(0);

  const columns = useMemo(() => {
    const helper = dataTableColumns<LeaveBalanceRow>();
    return helper.columns([
      helper.display({
        id: 'lastName',
        header: t('balances.columns.employee'),
        enableSorting: true,
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.team?.name ?? row.original.employee.employeeNumber}
          />
        ),
      }),
      helper.accessor('entitlementDays', {
        header: t('balances.columns.entitlement'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{row.original.entitlementDays}</NumberCell>,
      }),
      helper.accessor('carriedOverDays', {
        header: t('balances.columns.carriedOver'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            title={
              row.original.carryOverExpiresOn
                ? t('balance.expires', { date: format.date(row.original.carryOverExpiresOn) })
                : undefined
            }
            className={cn('tabular-nums', row.original.carriedOverDays === 0 && 'text-admin-text-tertiary')}
          >
            {row.original.carriedOverDays}
          </span>
        ),
      }),
      helper.accessor('adjustmentDays', {
        header: t('balances.columns.adjustments'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={cn('tabular-nums', row.original.adjustmentDays === 0 && 'text-admin-text-tertiary')}
          >
            {row.original.adjustmentDays > 0
              ? `+${row.original.adjustmentDays}`
              : row.original.adjustmentDays < 0
                ? `−${-row.original.adjustmentDays}`
                : '0'}
          </span>
        ),
      }),
      helper.accessor('usedDays', {
        header: t('balances.columns.used'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{row.original.usedDays}</NumberCell>,
      }),
      helper.accessor('approvedUpcomingDays', {
        header: t('balances.columns.planned'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{row.original.approvedUpcomingDays}</NumberCell>,
      }),
      helper.accessor('pendingDays', {
        header: t('balances.columns.pending'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={cn(
              'tabular-nums',
              row.original.pendingDays > 0 ? 'text-status-warning-text' : 'text-admin-text-tertiary',
            )}
          >
            {row.original.pendingDays}
          </span>
        ),
      }),
      helper.display({
        id: 'share',
        header: t('balances.columns.share'),
        meta: { className: 'w-[10rem]' },
        cell: ({ row }) => <ShareBar row={row.original} />,
      }),
      helper.accessor('remainingDays', {
        header: t('balances.columns.remaining'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={cn(
              'fga-body-strong tabular-nums',
              row.original.remainingDays < 0 ? 'text-status-danger-text' : 'text-text-primary',
            )}
          >
            {row.original.remainingDays}
          </span>
        ),
      }),
      ...(canAdjust
        ? [
            helper.display({
              id: 'adjust',
              header: () => <span className="sr-only">{t('balances.adjust')}</span>,
              meta: { align: 'right' },
              cell: ({ row }) => (
                <Button
                  size="small"
                  onClick={(event) => {
                    event.stopPropagation();
                    setAdjusting(row.original);
                  }}
                  aria-label={t('balances.adjustFor', { name: row.original.employee.displayName })}
                >
                  {t('balances.adjust')}
                </Button>
              ),
            }),
          ]
        : []),
    ]);
  }, [canAdjust, format, t]);

  const notAllowed = list.error instanceof ApiError && list.error.status === 403;

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[{ label: t('title'), href: '/leave' as Route }, { label: t('balances.title') }]}
        title={t('balances.title')}
        description={t('balances.description')}
        actions={
          <>
            <Select
              className="w-[9rem]"
              aria-label={t('balances.year')}
              value={String(year)}
              onValueChange={(next) => {
                setYear(Number(next));
                resetPage();
              }}
              options={[thisYear - 1, thisYear, thisYear + 1].map((option) => ({
                value: String(option),
                label: t('balances.yearOption', { year: option }),
              }))}
            />
            <Button asChild size="large">
              <Link href={'/leave' as Route}>
                <CalendarCheck2 aria-hidden strokeWidth={1.75} />
                {t('balances.requestsLink')}
              </Link>
            </Button>
          </>
        }
      />
      {notAllowed ? (
        <PermissionDenied area={t('balances.title')}>{t('balances.denied')}</PermissionDenied>
      ) : (
        <Card flush>
          <DataTable
            label={t('balances.title')}
            // Wider than the page at 1024 px in German: scroll sideways rather than clip under a sticky header.
            stickyHeader={false}
            toolbar={
              <FilterBar
                search={{
                  value: search,
                  onValueChange: (next) => {
                    setSearch(next);
                    resetPage();
                  },
                  label: t('balances.search'),
                  placeholder: t('balances.search'),
                }}
                filters={
                  <TeamFilter
                    value={teamId}
                    onChange={(next) => {
                      setTeamId(next);
                      resetPage();
                    }}
                  />
                }
                actions={<ShareLegend />}
              />
            }
            columns={columns}
            data={list.data?.items ?? NO_ROWS}
            getRowId={(row) => row.employee.id}
            status={list.status}
            error={list.error}
            onRetry={() => void list.refetch()}
            sort={sort}
            onSortChange={(next) => {
              setSort(
                next && next.field === 'lastName'
                  ? { field: 'lastName', direction: next.direction }
                  : { field: 'lastName', direction: 'asc' },
              );
              resetPage();
            }}
            page={list.data}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setSize(next);
              resetPage();
            }}
            itemsLabel={(total) => t('balances.items', { count: total })}
            loadingLabel={t('balances.loading')}
            fetching={list.isFetching && list.isPlaceholderData}
            empty={
              filtered ? (
                <NoResults
                  onClear={() => {
                    setTeamId(undefined);
                    setSearch('');
                    resetPage();
                  }}
                >
                  {t('balances.emptyFiltered')}
                </NoResults>
              ) : (
                <EmptyState icon={<Scale strokeWidth={1.75} />} title={t('balances.emptyTitle')}>
                  {t('balances.emptyBody', { year })}
                </EmptyState>
              )
            }
          />
        </Card>
      )}
      {adjusting ? (
        <AdjustDialog
          row={adjusting}
          onClose={() => setAdjusting(undefined)}
          onStale={() => void list.refetch()}
        />
      ) : null}
    </PageBody>
  );
}

const SHARE_SEGMENTS = [
  { key: 'used', className: 'bg-text-primary' },
  { key: 'planned', className: 'bg-brand-fiber-cyan' },
  { key: 'pending', className: 'bg-status-warning' },
  { key: 'remaining', className: 'bg-surface-sunken' },
] as const;

/** Used, planned, pending and remaining days side by side, in proportion to the year's total (display only). */
function ShareBar({ row }: { row: LeaveBalanceRow }) {
  const values = {
    used: row.usedDays,
    planned: row.approvedUpcomingDays,
    pending: row.pendingDays,
    remaining: Math.max(row.remainingDays, 0),
  };
  const any = Object.values(values).some((value) => value > 0);
  return (
    <span aria-hidden className="flex h-6 w-full gap-2 overflow-hidden rounded-full bg-surface-sunken">
      {any
        ? SHARE_SEGMENTS.filter((segment) => values[segment.key] > 0).map((segment) => (
            <span
              key={segment.key}
              className={segment.className}
              style={{ flexGrow: values[segment.key], flexBasis: 0 }}
            />
          ))
        : null}
    </span>
  );
}

function ShareLegend() {
  const t = useTranslations('leave.balances.legend');
  return (
    <ul aria-hidden className="hidden items-center gap-12 fga-caption text-admin-text-tertiary desktop:flex">
      {SHARE_SEGMENTS.map((segment) => (
        <li key={segment.key} className="flex items-center gap-4">
          <span className={cn('size-8 rounded-full border border-admin-border-default', segment.className)} />
          {t(segment.key)}
        </li>
      ))}
    </ul>
  );
}

function AdjustDialog({
  row,
  onClose,
  onStale,
}: {
  row: LeaveBalanceRow;
  onClose: () => void;
  /** Someone changed the balance since the list was loaded: reload it. */
  onStale: () => void;
}) {
  const t = useTranslations('leave.adjust');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const adjust = useAdjustBalance(row.employee.id, row.year);
  const earlier = useBalanceAdjustments(row.employee.id, row.year);
  const [direction, setDirection] = useState<'add' | 'deduct'>('add');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<unknown>();
  const [conflict, setConflict] = useState(false);

  const amount = Number(days);
  const daysValid = /^\d+$/.test(days) && amount >= 1 && amount <= DAYS_MAX;
  const reasonValid = reason.trim().length > 0;

  function submit() {
    setTouched(true);
    setError(undefined);
    if (!daysValid || !reasonValid) return;
    adjust.mutate(
      { days: direction === 'add' ? amount : -amount, reason: reason.trim(), version: row.version },
      {
        onSuccess: (balance) => {
          notify.success(
            t('saved', { name: row.employee.displayName, remaining: format.days(balance.remainingDays) }),
          );
          onClose();
        },
        onError: (failure) => {
          if (failure instanceof ApiError && failure.isConflict) setConflict(true);
          else setError(failure);
        },
      },
    );
  }

  return (
    <>
      <Dialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        busy={adjust.isPending}
        title={t('title')}
        subtitle={t('subtitle')}
        footer={
          <>
            <Button onClick={onClose} disabled={adjust.isPending}>
              {t('cancel')}
            </Button>
            <Button variant="primary" onClick={submit} loading={adjust.isPending}>
              {t('save')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-16">
          {error ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <div className="flex items-center gap-12 rounded-card border border-admin-border-default p-12">
            <Avatar name={row.employee.displayName} size="medium" />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate fga-body-strong text-text-primary">{row.employee.displayName}</p>
              <p className="truncate fga-caption text-admin-text-tertiary">
                {[row.employee.employeeNumber, row.team?.name, t('year', { year: row.year })]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <p className="fga-body-strong text-text-primary tabular-nums">
                {format.days(row.remainingDays)}
              </p>
              <p className="fga-caption text-admin-text-tertiary">{t('remaining')}</p>
            </div>
          </div>
          <div className="grid gap-16 tablet:grid-cols-2">
            <div className="flex flex-col gap-6">
              <span className="fga-label text-text-primary">{t('direction')}</span>
              <SegmentedControl
                aria-label={t('direction')}
                value={direction}
                onValueChange={setDirection}
                options={[
                  { value: 'add', label: t('add') },
                  { value: 'deduct', label: t('deduct') },
                ]}
              />
            </div>
            <Field
              label={t('days')}
              required
              error={touched && !daysValid ? t('daysInvalid', { max: DAYS_MAX }) : undefined}
            >
              <Input
                inputMode="numeric"
                value={days}
                onChange={(event) => setDays(event.target.value.replace(/[^\d]/g, ''))}
                autoFocus
              />
            </Field>
          </div>
          <Field
            label={t('reason')}
            required
            error={touched && !reasonValid ? t('reasonRequired') : undefined}
            hint={t('reasonHint', { count: reason.length, max: REASON_MAX })}
          >
            <Textarea
              value={reason}
              maxLength={REASON_MAX}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
            />
          </Field>
          <p className="fga-caption text-admin-text-tertiary">{t('resultNote')}</p>
          <div className="flex flex-col gap-8">
            <p className="fga-label text-admin-text-tertiary">{t('earlier')}</p>
            {earlier.isPending ? (
              <div role="status" aria-label={t('loadingEarlier')} className="flex flex-col gap-6">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-2/3" />
              </div>
            ) : earlier.isError ? (
              <p role="alert" className="fga-caption text-status-danger-text">
                {errorMessage(earlier.error)}
              </p>
            ) : earlier.data.length === 0 ? (
              <p className="fga-body-default text-admin-text-tertiary">{t('noEarlier')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-admin-border-default">
                {earlier.data.map((item) => (
                  <li key={item.id} className="flex gap-12 py-8">
                    <span className="w-64 shrink-0 fga-body-strong text-text-primary tabular-nums">
                      {format.signedDays(item.days)}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="fga-body-default text-text-primary">{item.reason}</span>
                      <span className="fga-caption text-admin-text-tertiary">
                        {[item.createdByName, format.moment(item.createdAt)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Dialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          onStale();
          onClose();
        }}
        reloading={false}
        title={t('conflictTitle')}
        description={t('conflictBody')}
        reloadLabel={t('conflictReload')}
      />
    </>
  );
}
