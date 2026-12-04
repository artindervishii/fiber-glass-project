'use client';

import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Card } from '@/components/data/Card';
import { EmptyState } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { EmptyValue, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useClockTime, useDayFormat, useDurationFormat } from '../../working-hours/format';
import { type TimeCorrection, useEmployeeCorrections } from '../api';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

/** Employee corrections (04): every time correction request, newest first; a row opens the request. */
export function CorrectionsTab() {
  const t = useTranslations('employees.corrections');
  const tTabs = useTranslations('employees.profile.tabs');
  const employee = useProfileEmployee();
  const can = useCan();
  const router = useRouter();
  const params = useQueryParams();
  const format = useFormatter();
  const day = useDayFormat();
  const clock = useClockTime();
  const { duration } = useDurationFormat();
  const page = params.getNumber('page', 0);
  const allowed = can('corrections.read', 'TEAM');
  const query = useEmployeeCorrections(employee.id, page, allowed);

  const columns = useMemo(() => {
    const helper = dataTableColumns<TimeCorrection>();
    const values = (correction: TimeCorrection) => {
      const v = correction.requested;
      const parts = [
        v.startAt ? t('start', { time: clock(v.startAt, employee.timeZone) }) : undefined,
        v.endAt ? t('end', { time: clock(v.endAt, employee.timeZone) }) : undefined,
        v.breakMinutes !== undefined ? t('break', { time: duration(v.breakMinutes) }) : undefined,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' · ') : undefined;
    };
    return helper.columns([
      helper.display({
        id: 'date',
        header: t('columns.date'),
        cell: ({ row }) => <span className="whitespace-nowrap">{day.short(row.original.date)}</span>,
      }),
      helper.display({
        id: 'request',
        header: t('columns.request'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <TwoLineCell
            primary={t(`types.${row.original.type}`)}
            secondary={t(`reasons.${row.original.reasonCode}`)}
          />
        ),
      }),
      helper.display({
        id: 'requested',
        header: t('columns.requested'),
        cell: ({ row }) => {
          const text = values(row.original);
          return text ? <span className="tabular-nums">{text}</span> : <EmptyValue label={t('none')} />;
        },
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
  }, [clock, day, duration, employee.timeZone, format, t]);

  if (!allowed) return <PermissionDenied area={tTabs('corrections')} headingLevel="h2" />;

  return (
    <Card title={t('title')} flush>
      <DataTable<TimeCorrection>
        label={t('title')}
        columns={columns}
        data={query.data?.items ?? []}
        getRowId={(row) => row.id}
        status={query.status}
        error={query.error}
        onRetry={() => void query.refetch()}
        fetching={query.isFetching && query.isPlaceholderData}
        page={query.data}
        onPageChange={(next) => params.set({ page: next || undefined })}
        stickyHeader={false}
        onRowClick={(row) => router.push(recordRoutes.timeCorrection(row.id))}
        empty={<EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>}
      />
    </Card>
  );
}
