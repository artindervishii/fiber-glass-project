'use client';

import { ExternalLink, Info, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { MenuItem } from '@/components/overlay/Menu';
import { EmptyValue, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { ChoiceFilter } from '../employees/ChoiceFilter';
import { useQueryParams, useSearchParam } from '../employees/useQueryParams';
import { useTeamOptions } from '../teams/api';
import { type SummaryRow, useTimesheetSummary } from './api';
import { progressRatio, useDurationFormat } from './format';
import { Meter } from './WeekStrip';

/**
 * The month (07): one row per employee with the month's totals as the backend calculates them: worked against
 * the target, overtime under the company's rule, missing time, breaks, days worked and days that need a look.
 * A row opens the employee's timesheet at the start of the month.
 */
export function MonthSummary({ from, to }: { from: string; to: string }) {
  const t = useTranslations('hours.month');
  const tTable = useTranslations('hours.table');
  const tActions = useTranslations('hours.actions');
  const router = useRouter();
  const params = useQueryParams();
  const { duration, signed } = useDurationFormat();
  const teams = useTeamOptions();
  const teamId = params.get('team');
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE);
  const { text, setText, applied } = useSearchParam(params);
  const search = applied || undefined;
  const list = useTimesheetSummary({ from, to, teamId, search, page, size });
  const rows = list.data?.items ?? [];

  const columns = useMemo(() => {
    const helper = dataTableColumns<SummaryRow>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: tTable('employee'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.team?.name ?? row.original.employee.employeeNumber}
          />
        ),
      }),
      helper.display({
        id: 'worked',
        header: t('worked'),
        meta: { className: 'min-w-44' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-col gap-4">
              <span className="flex items-baseline gap-6 tabular-nums">
                <span className="fga-body-strong text-text-primary">{duration(r.workedMinutes)}</span>
                <span className="fga-caption text-admin-text-tertiary">
                  {t('ofTarget', { target: duration(r.targetMinutes) })}
                </span>
              </span>
              <Meter
                ratio={progressRatio(r.workedMinutes, r.targetMinutes)}
                label={t('meter', { worked: duration(r.workedMinutes), target: duration(r.targetMinutes) })}
              />
            </div>
          );
        },
      }),
      helper.display({
        id: 'credited',
        header: t('credited'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.creditedMinutes > 0 ? (
            <span className="text-admin-text-secondary tabular-nums">
              {duration(row.original.creditedMinutes)}
            </span>
          ) : (
            <EmptyValue label={t('noCredited')} />
          ),
      }),
      helper.display({
        id: 'overtime',
        header: t('overtime'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={cn(
              'tabular-nums',
              row.original.overtimeMinutes > 0 ? 'text-text-primary' : 'text-admin-text-tertiary',
            )}
          >
            {signed(row.original.overtimeMinutes)}
          </span>
        ),
      }),
      helper.display({
        id: 'missing',
        header: t('missing'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={cn(
              'tabular-nums',
              row.original.missingMinutes > 0 ? 'text-status-danger-text' : 'text-admin-text-tertiary',
            )}
          >
            {duration(row.original.missingMinutes)}
          </span>
        ),
      }),
      helper.display({
        id: 'breaks',
        header: t('breaks'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="text-admin-text-secondary tabular-nums">
            {duration(row.original.breakMinutes)}
          </span>
        ),
      }),
      helper.display({
        id: 'days',
        header: t('days'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-text-primary tabular-nums">
            {t('daysValue', { worked: row.original.workedDays, working: row.original.workingDays })}
          </span>
        ),
      }),
      helper.display({
        id: 'issues',
        header: t('issues'),
        meta: { className: 'min-w-44' },
        cell: ({ row }) => <IssueMarks row={row.original} />,
      }),
    ]);
  }, [duration, signed, t, tTable]);

  const teamOptions = (teams.data ?? []).map((team) => ({ value: team.id, label: team.name }));
  const filtered = Boolean(search || teamId);

  return (
    <div className="flex flex-col gap-16">
      {/* The table's scroll area isn't positioned, so its hidden "Row actions" label would widen the page. */}
      <div className="relative min-w-0 overflow-x-clip">
        <DataTable<SummaryRow>
          label={t('label')}
          columns={columns}
          data={rows}
          getRowId={(row) => row.employee.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          fetching={list.isFetching && list.isPlaceholderData}
          loadingLabel={tTable('loading')}
          page={list.data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          onPageSizeChange={(next) => params.set({ size: next, page: undefined })}
          itemsLabel={(total) => t('items', { total })}
          onRowClick={(row) => router.push(recordRoutes.employeeHours(row.employee.id, from))}
          rowActions={(row) => (
            <>
              <MenuItem
                icon={<ExternalLink strokeWidth={1.75} />}
                onSelect={() => router.push(recordRoutes.employeeHours(row.employee.id, from))}
              >
                {tActions('open')}
              </MenuItem>
              <MenuItem
                icon={<UserRound strokeWidth={1.75} />}
                onSelect={() => router.push(recordRoutes.employee(row.employee.id))}
              >
                {tActions('openEmployee')}
              </MenuItem>
            </>
          )}
          toolbar={
            <FilterBar
              search={{ value: text, onValueChange: setText, label: tTable('search') }}
              filters={
                <ChoiceFilter
                  label={tTable('team')}
                  value={teamId}
                  options={teamOptions}
                  loading={teams.isPending}
                  failed={teams.isError}
                  onChange={(value) => params.set({ team: value, page: undefined })}
                />
              }
            />
          }
          empty={
            filtered ? (
              <NoResults
                query={search}
                onClear={() => {
                  setText('');
                  params.set({ q: undefined, team: undefined, page: undefined });
                }}
              >
                {tTable('noResults')}
              </NoResults>
            ) : (
              <EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>
            )
          }
        />
      </div>
      <p className="flex items-start gap-8 px-4 fga-caption text-admin-text-tertiary">
        <Info aria-hidden className="mt-2 size-12 shrink-0" strokeWidth={2} />
        {t('note')}
      </p>
    </div>
  );
}

function IssueMarks({ row }: { row: SummaryRow }) {
  const t = useTranslations('hours.month.issue');
  const s = row.statusDays;
  const marks = [
    s.missingClockOut > 0 ? (
      <StatusMark key="m" tone="danger" className="fga-caption">
        {t('missingClockOut', { count: s.missingClockOut })}
      </StatusMark>
    ) : null,
    s.needsReview > 0 ? (
      <StatusMark key="r" tone="warning" className="fga-caption">
        {t('needsReview', { count: s.needsReview })}
      </StatusMark>
    ) : null,
    s.incomplete > 0 ? (
      <StatusMark key="i" tone="warning" className="fga-caption">
        {t('incomplete', { count: s.incomplete })}
      </StatusMark>
    ) : null,
    s.correctionPending > 0 ? (
      <StatusMark key="c" tone="info" className="fga-caption">
        {t('correctionPending', { count: s.correctionPending })}
      </StatusMark>
    ) : null,
  ].filter(Boolean);
  if (marks.length === 0) return <EmptyValue label={t('none')} />;
  return <div className="flex flex-col items-start gap-2">{marks}</div>;
}
