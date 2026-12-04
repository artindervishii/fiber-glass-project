'use client';

import { ArrowRight } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useDayFormat } from '../../working-hours/format';
import { type LeaveRequest, useEmployeeLeaveRequests, useLeaveBalance } from '../api';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

/** Leave › Balances, where a balance is adjusted with a reason. */
const LEAVE_BALANCES: Route = '/leave/balances';

/** Employee leave (04): this year's balance and every request, newest first. */
export function LeaveTab() {
  const t = useTranslations('employees.leave');
  const tTabs = useTranslations('employees.profile.tabs');
  const tType = useTranslations('hours.day.leave');
  const employee = useProfileEmployee();
  const can = useCan();
  const router = useRouter();
  const params = useQueryParams();
  const day = useDayFormat();
  const format = useFormatter();
  const page = params.getNumber('page', 0);
  const allowed = can('leave.read', 'TEAM');
  const year = Number(todayIn(employee.timeZone).slice(0, 4));
  const balance = useLeaveBalance(employee.id, year, allowed);
  const requests = useEmployeeLeaveRequests(employee.id, page, allowed);

  const columns = useMemo(() => {
    const helper = dataTableColumns<LeaveRequest>();
    return helper.columns([
      helper.display({
        id: 'number',
        header: t('columns.number'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">{row.original.requestNumber}</span>
        ),
      }),
      helper.display({ id: 'type', header: t('columns.type'), cell: ({ row }) => tType(row.original.type) }),
      helper.display({
        id: 'dates',
        header: t('columns.dates'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.startDate === row.original.endDate
              ? day.medium(row.original.startDate)
              : day.range(row.original.startDate, row.original.endDate)}
          </span>
        ),
      }),
      helper.display({
        id: 'days',
        header: t('columns.days'),
        meta: { align: 'right' },
        cell: ({ row }) => row.original.workingDays,
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      }),
      helper.display({
        id: 'submitted',
        header: t('columns.submitted'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-admin-text-tertiary">
            {format.dateTime(new Date(row.original.submittedAt), { dateStyle: 'medium' })}
          </span>
        ),
      }),
    ]);
  }, [day, format, t, tType]);

  if (!allowed) return <PermissionDenied area={tTabs('leave')} headingLevel="h2" />;

  return (
    <div className="flex flex-col gap-card-gap">
      <Card
        title={t('balanceTitle', { year })}
        actions={
          // Entitlement and adjustments are changed on Leave › Balances, with a reason, not here.
          can('leave.balances.manage') ? (
            <Button asChild variant="ghost" size="small">
              <Link href={LEAVE_BALANCES}>
                {t('changeBalance')}
                <ArrowRight strokeWidth={1.75} />
              </Link>
            </Button>
          ) : undefined
        }
      >
        {balance.isPending ? (
          <Skeleton className="h-56" />
        ) : balance.isError ? (
          <ErrorState
            error={balance.error}
            title={t('balanceFailed')}
            onRetry={() => void balance.refetch()}
          />
        ) : !balance.data ? (
          <p className="fga-body-default text-admin-text-tertiary">{t('noBalance', { year })}</p>
        ) : (
          <dl className="grid grid-cols-2 gap-x-24 gap-y-16 tablet:grid-cols-4 desktop:grid-cols-7">
            <Figure label={t('left')} value={balance.data.remainingDays} strong />
            <Figure label={t('total')} value={balance.data.totalDays} />
            <Figure label={t('entitlement')} value={balance.data.entitlementDays} />
            <Figure
              label={t('carriedOver')}
              value={balance.data.carriedOverDays}
              caption={
                balance.data.carryOverExpiresOn && balance.data.carriedOverDays > 0
                  ? t('expires', { date: day.medium(balance.data.carryOverExpiresOn) })
                  : undefined
              }
            />
            <Figure label={t('used')} value={balance.data.usedDays} />
            <Figure label={t('planned')} value={balance.data.approvedUpcomingDays} />
            <Figure label={t('pending')} value={balance.data.pendingDays} />
          </dl>
        )}
      </Card>
      <Card title={t('requestsTitle')} flush>
        <DataTable<LeaveRequest>
          label={t('requestsTitle')}
          columns={columns}
          data={requests.data?.items ?? []}
          getRowId={(row) => row.id}
          status={requests.status}
          error={requests.error}
          onRetry={() => void requests.refetch()}
          fetching={requests.isFetching && requests.isPlaceholderData}
          page={requests.data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          stickyHeader={false}
          onRowClick={(row) => router.push(recordRoutes.leaveRequest(row.id))}
          empty={<EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>}
        />
      </Card>
    </div>
  );
}

function Figure({
  label,
  value,
  caption,
  strong = false,
}: {
  label: string;
  value: number;
  caption?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <dt className="truncate fga-label text-admin-text-tertiary">{label}</dt>
      <dd
        className={
          strong
            ? 'fga-display-kpi text-text-primary tabular-nums'
            : 'fga-heading-section text-text-primary tabular-nums'
        }
      >
        {value}
      </dd>
      {caption ? <dd className="fga-caption text-admin-text-tertiary">{caption}</dd> : null}
    </div>
  );
}
