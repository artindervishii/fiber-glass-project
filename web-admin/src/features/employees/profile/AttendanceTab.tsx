'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { EmptyState } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { EmptyValue } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { type DaySummary, useEmployeeMonth } from '../../working-hours/api';
import { useClockTime, useDayFormat, useDurationFormat } from '../../working-hours/format';
import { MonthStepper } from '../../working-hours/Steppers';
import { useDayState } from '../../working-hours/WeekStrip';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

const EMPTY: DaySummary[] = [];

/** Employee attendance (04): the month day by day, newest first; a day opens its time entry details. */
export function AttendanceTab() {
  const t = useTranslations('employees.attendance');
  const tTabs = useTranslations('employees.profile.tabs');
  const employee = useProfileEmployee();
  const can = useCan();
  const router = useRouter();
  const params = useQueryParams();
  const thisMonth = todayIn(employee.timeZone).slice(0, 7);
  const monthParam = params.get('month');
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : thisMonth;
  const allowed = can('attendance.read', 'TEAM') || can('timesheets.read', 'TEAM');
  const query = useEmployeeMonth(employee.id, month, allowed);
  const day = useDayFormat();
  const clock = useClockTime();
  const { duration } = useDurationFormat();
  const dayState = useDayState();

  const rows = useMemo(
    () => (query.data?.days ?? EMPTY).filter((d) => d.kind !== 'FUTURE').reverse(),
    [query.data],
  );

  const columns = useMemo(() => {
    const helper = dataTableColumns<DaySummary>();
    const time = (instant: string | undefined) =>
      instant ? (
        <span className="tabular-nums">{clock(instant, employee.timeZone)}</span>
      ) : (
        <EmptyValue label={t('none')} />
      );
    return helper.columns([
      helper.display({
        id: 'date',
        header: t('columns.date'),
        cell: ({ row }) => <span className="whitespace-nowrap">{day.short(row.original.date)}</span>,
      }),
      helper.display({
        id: 'in',
        header: t('columns.in'),
        cell: ({ row }) => time(row.original.firstStartAt),
      }),
      helper.display({
        id: 'out',
        header: t('columns.out'),
        cell: ({ row }) =>
          row.original.inProgress ? (
            <span className="text-admin-text-tertiary">{t('running')}</span>
          ) : (
            time(row.original.lastEndAt)
          ),
      }),
      helper.display({
        id: 'break',
        header: t('columns.break'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.breakMinutes > 0 ? (
            duration(row.original.breakMinutes)
          ) : (
            <EmptyValue label={t('none')} />
          ),
      }),
      helper.display({
        id: 'worked',
        header: t('columns.worked'),
        meta: { align: 'right' },
        cell: ({ row }) => {
          const { workedMinutes, creditedMinutes, inProgress } = row.original;
          if (workedMinutes > 0 || inProgress) {
            return <span className="fga-body-strong">{duration(workedMinutes)}</span>;
          }
          if (creditedMinutes > 0) {
            return (
              <span className="text-admin-text-tertiary">
                {t('credited', { time: duration(creditedMinutes) })}
              </span>
            );
          }
          return <EmptyValue label={t('none')} />;
        },
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => {
          const state = dayState(row.original);
          return state ? <StatusMark tone={state.tone}>{state.label}</StatusMark> : null;
        },
      }),
    ]);
  }, [clock, day, dayState, duration, employee.timeZone, t]);

  if (!allowed) return <PermissionDenied area={tTabs('attendance')} headingLevel="h2" />;

  return (
    <Card
      title={t('title')}
      actions={
        <MonthStepper
          month={month}
          current={thisMonth}
          onChange={(next) => params.set({ month: next === thisMonth ? undefined : next })}
        />
      }
      flush
    >
      <DataTable<DaySummary>
        label={t('title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.date}
        status={query.status}
        error={query.error}
        onRetry={() => void query.refetch()}
        fetching={query.isFetching && query.isPlaceholderData}
        density="compact"
        stickyHeader={false}
        onRowClick={(row) => router.push(recordRoutes.employeeHours(employee.id, row.date))}
        empty={<EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>}
      />
    </Card>
  );
}
