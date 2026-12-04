'use client';

import type { RowSelectionState } from '@tanstack/react-table';
import { CircleCheck, ExternalLink, MessageCircleQuestion, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { addDaysIso } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { Tabs } from '@/components/navigation/Tabs';
import { MenuItem, MenuSeparator } from '@/components/overlay/Menu';
import { BulkBar } from '@/components/table/BulkBar';
import { PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useAccess, useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { ChoiceFilter } from '../employees/ChoiceFilter';
import { useQueryParams, useSearchParam } from '../employees/useQueryParams';
import { useTeamOptions } from '../teams/api';
import {
  useWeekReviewOverview,
  useWeekReviews,
  WEEK_REVIEW_STATUSES,
  type WeekReview,
  type WeekReviewOverview,
  type WeekReviewStatus,
} from './api';
import { DayCell, DayCellLegend } from './DayCell';
import { Figure } from './Figure';
import { progressRatio, useDayFormat, useDurationFormat } from './format';
import { ApproveDialog, ClarifyDialog } from './ReviewDialogs';
import { ReviewStatus } from './ReviewStatus';

type Tab = 'all' | WeekReviewStatus;
const TABS: readonly Tab[] = ['all', ...WEEK_REVIEW_STATUSES];

/** Whether the signed-in reviewer may approve this week now (the backend decides; this only shows the action). */
export function useReviewRights() {
  const can = useCan();
  const access = useAccess();
  const canApprove = can('timesheets.approve', 'TEAM');
  return useMemo(
    () => ({
      canApprove,
      canClarify: (review: WeekReview) => canApprove && review.employee.id !== access.employeeId,
      canApproveWeek: (review: WeekReview) =>
        canApprove &&
        review.employee.id !== access.employeeId &&
        review.status !== 'APPROVED' &&
        review.pendingCorrectionDays === 0,
    }),
    [access.employeeId, canApprove],
  );
}

/**
 * The week (07): the backend's totals of the week, the review tabs, and one row per employee with the seven days,
 * totals and review status. Rows open the employee's timesheet; selected weeks can be approved together.
 */
export function WeekReviews({ weekStart, isoWeek }: { weekStart: string; isoWeek: number }) {
  const t = useTranslations('hours');
  const router = useRouter();
  const params = useQueryParams();
  const dayFormat = useDayFormat();
  const { duration, signed } = useDurationFormat();
  const rights = useReviewRights();
  const teams = useTeamOptions();

  const tabParam = params.get('status');
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'all';
  const teamId = params.get('team');
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const { text, setText, applied } = useSearchParam(params, { onChange: () => setSelection({}) });
  const [approving, setApproving] = useState<readonly WeekReview[]>();
  const [clarifying, setClarifying] = useState<WeekReview>();

  const search = applied || undefined;
  const overview = useWeekReviewOverview({ weekStart, teamId, search });
  const list = useWeekReviews({
    weekStart,
    teamId,
    search,
    status: tab === 'all' ? undefined : tab,
    page,
    size,
  });
  const rows = useMemo(() => list.data?.items ?? [], [list.data]);
  const selected = rows.filter((row) => selection[row.employee.id]);

  const setFilter = (changes: Record<string, string | undefined>) => {
    setSelection({});
    params.set({ ...changes, page: undefined });
  };

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDaysIso(weekStart, index)),
    [weekStart],
  );

  const columns = useMemo(() => {
    const helper = dataTableColumns<WeekReview>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('table.employee'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.team?.name ?? row.original.employee.employeeNumber}
          />
        ),
      }),
      ...days.map((date, index) =>
        helper.display({
          id: `day-${index}`,
          header: () => (
            <span className="whitespace-nowrap">
              {dayFormat.weekday(date)} {dayFormat.dayOfMonth(date)}
            </span>
          ),
          meta: { align: 'center' },
          cell: ({ row }) => {
            const day = row.original.days.find((d) => d.date === date);
            return day ? <DayCell day={day} /> : null;
          },
        }),
      ),
      helper.display({
        id: 'worked',
        header: t('table.worked'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="flex flex-col items-end">
            <span className="fga-body-strong text-text-primary tabular-nums">
              {duration(row.original.workedMinutes)}
            </span>
            <span className="fga-caption whitespace-nowrap text-admin-text-tertiary tabular-nums">
              {t('table.ofTarget', { target: duration(row.original.targetMinutes) })}
            </span>
            {row.original.creditedMinutes > 0 ? (
              <span className="fga-caption whitespace-nowrap text-admin-text-tertiary tabular-nums">
                {t('table.credited', { credited: duration(row.original.creditedMinutes) })}
              </span>
            ) : null}
          </span>
        ),
      }),
      helper.display({
        id: 'overtime',
        header: t('table.overtime'),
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
        header: t('table.missing'),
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
        id: 'review',
        header: t('table.review'),
        meta: { className: 'min-w-44' },
        cell: ({ row }) => <ReviewCell review={row.original} />,
      }),
    ]);
  }, [dayFormat, days, duration, signed, t]);

  const filtered = Boolean(search || teamId);
  const counts: Record<Tab, number | undefined> = {
    all: overview.data?.employees,
    NOT_REVIEWED: overview.data?.notReviewed,
    REOPENED: overview.data?.reopened,
    CLARIFICATION_REQUESTED: overview.data?.clarificationRequested,
    APPROVED: overview.data?.approved,
  };
  const teamOptions = (teams.data ?? []).map((team) => ({ value: team.id, label: team.name }));

  return (
    <div className="flex flex-col gap-section-gap">
      <WeekFigures overview={overview.data} loading={overview.isPending} />
      {overview.data && overview.data.employees > 0 ? (
        <WeekBanner overview={overview.data} isoWeek={isoWeek} />
      ) : null}
      <div className="flex flex-col gap-16">
        <Tabs<Tab>
          aria-label={t('tabs.label')}
          value={tab}
          onValueChange={(next) => setFilter({ status: next === 'all' ? undefined : next })}
          items={TABS.map((value) => ({ value, label: t(`tabs.${value}`), count: counts[value] }))}
        />
        {/* The table's scroll area isn't positioned, so its hidden "Row actions" label would widen the page. */}
        <div className="relative min-w-0 overflow-x-clip">
          <DataTable<WeekReview>
            label={t('table.label', { week: isoWeek })}
            columns={columns}
            data={rows}
            getRowId={(row) => row.employee.id}
            status={list.status}
            error={list.error}
            onRetry={() => void list.refetch()}
            fetching={list.isFetching && list.isPlaceholderData}
            loadingLabel={t('table.loading')}
            page={list.data}
            onPageChange={(next) => {
              setSelection({});
              params.set({ page: next || undefined });
            }}
            onPageSizeChange={(next) => {
              setSelection({});
              params.set({ size: next, page: undefined });
            }}
            itemsLabel={(total) => t('table.items', { total })}
            stickyHeader={false}
            rowSelection={rights.canApprove ? selection : undefined}
            onRowSelectionChange={rights.canApprove ? setSelection : undefined}
            canSelectRow={rights.canApproveWeek}
            onRowClick={(row) => router.push(recordRoutes.employeeHours(row.employee.id, weekStart))}
            rowActions={(row) => (
              <>
                <MenuItem
                  icon={<ExternalLink strokeWidth={1.75} />}
                  onSelect={() => router.push(recordRoutes.employeeHours(row.employee.id, weekStart))}
                >
                  {t('actions.open')}
                </MenuItem>
                <MenuItem
                  icon={<UserRound strokeWidth={1.75} />}
                  onSelect={() => router.push(recordRoutes.employee(row.employee.id))}
                >
                  {t('actions.openEmployee')}
                </MenuItem>
                {rights.canClarify(row) ? (
                  <>
                    <MenuSeparator />
                    {rights.canApproveWeek(row) ? (
                      <MenuItem
                        icon={<CircleCheck strokeWidth={1.75} />}
                        onSelect={() => setApproving([row])}
                      >
                        {t('actions.approve')}
                      </MenuItem>
                    ) : null}
                    <MenuItem
                      icon={<MessageCircleQuestion strokeWidth={1.75} />}
                      onSelect={() => setClarifying(row)}
                    >
                      {t('actions.clarify')}
                    </MenuItem>
                  </>
                ) : null}
              </>
            )}
            toolbar={
              <FilterBar
                search={{ value: text, onValueChange: setText, label: t('table.search') }}
                filters={
                  <ChoiceFilter
                    label={t('table.team')}
                    value={teamId}
                    options={teamOptions}
                    loading={teams.isPending}
                    failed={teams.isError}
                    onChange={(value) => setFilter({ team: value })}
                  />
                }
              />
            }
            bulkBar={
              <BulkBar count={selected.length} onClear={() => setSelection({})}>
                <Button
                  variant="primary"
                  icon={<CircleCheck strokeWidth={1.75} />}
                  onClick={() => setApproving(selected)}
                >
                  {t('actions.approveSelected', { count: selected.length })}
                </Button>
              </BulkBar>
            }
            empty={
              filtered ? (
                <NoResults
                  query={search}
                  onClear={() => {
                    setText('');
                    setFilter({ q: undefined, team: undefined });
                  }}
                >
                  {t('table.noResults')}
                </NoResults>
              ) : tab !== 'all' ? (
                <EmptyState
                  title={t('table.emptyTabTitle')}
                  actions={
                    <Button onClick={() => setFilter({ status: undefined })}>{t('table.showAll')}</Button>
                  }
                >
                  {t('table.emptyTabBody')}
                </EmptyState>
              ) : (
                <EmptyState title={t('table.emptyTitle')}>{t('table.emptyBody')}</EmptyState>
              )
            }
          />
        </div>
        {rows.length > 0 ? <DayCellLegend className="px-4" /> : null}
      </div>
      {approving ? (
        <ApproveDialog
          reviews={approving}
          isoWeek={isoWeek}
          onOpenChange={(open) => (open ? undefined : setApproving(undefined))}
          onApproved={(ids) =>
            setSelection((current) =>
              Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id))),
            )
          }
        />
      ) : null}
      {clarifying ? (
        <ClarifyDialog
          review={clarifying}
          onOpenChange={(open) => (open ? undefined : setClarifying(undefined))}
        />
      ) : null}
    </div>
  );
}

function ReviewCell({ review }: { review: WeekReview }) {
  const t = useTranslations('hours.table');
  return (
    <div className="flex flex-col items-start gap-4">
      <ReviewStatus status={review.status} />
      {review.pendingCorrectionDays > 0 ? (
        <StatusMark tone="info" className="fga-caption">
          {t('pendingCorrections', { count: review.pendingCorrectionDays })}
        </StatusMark>
      ) : review.openIssueDays > 0 ? (
        <StatusMark tone="warning" className="fga-caption">
          {t('openIssues', { count: review.openIssueDays })}
        </StatusMark>
      ) : null}
      {!review.weekComplete ? (
        <span className="fga-caption text-admin-text-tertiary">{t('weekRunning')}</span>
      ) : null}
    </div>
  );
}

/** The week's totals for everyone the filters show, each figure as the backend summed it. */
function WeekFigures({ overview, loading }: { overview?: WeekReviewOverview; loading: boolean }) {
  const t = useTranslations('hours.overview');
  const { duration, signed } = useDurationFormat();
  const o = overview;
  return (
    <Card flush aria-label={t('label')}>
      <dl className="grid divide-admin-border-default max-tablet:divide-y tablet:grid-cols-2 tablet:divide-x desktop:grid-cols-4">
        <Figure
          label={t('worked')}
          value={o ? duration(o.workedMinutes) : ''}
          target={o ? t('ofTarget', { target: duration(o.targetMinutes) }) : undefined}
          meter={o ? progressRatio(o.workedMinutes, o.targetMinutes) : undefined}
          caption={
            o && o.creditedMinutes > 0 ? t('credited', { credited: duration(o.creditedMinutes) }) : undefined
          }
          loading={loading}
        />
        <Figure
          label={t('missing')}
          value={o ? duration(o.missingMinutes) : ''}
          tone={o && o.missingMinutes > 0 ? 'danger' : undefined}
          caption={o ? t('incompleteDays', { count: o.incompleteDays }) : undefined}
          loading={loading}
        />
        <Figure
          label={t('overtime')}
          value={o ? signed(o.overtimeMinutes) : ''}
          caption={o ? t('overtimeCaption', { count: o.employeesWithOvertime }) : undefined}
          loading={loading}
        />
        <Figure
          label={t('review')}
          value={o ? t('reviewValue', { approved: o.approved, total: o.employees }) : ''}
          meter={o ? progressRatio(o.approved, o.employees) : undefined}
          caption={o ? t('readyCaption', { count: o.readyToApprove }) : undefined}
          loading={loading}
        />
      </dl>
    </Card>
  );
}

function WeekBanner({ overview, isoWeek }: { overview: WeekReviewOverview; isoWeek: number }) {
  const t = useTranslations('hours.banner');
  const pending =
    overview.employeesWithPendingCorrections > 0
      ? ` ${t('pending', { count: overview.employeesWithPendingCorrections })}`
      : '';
  if (!overview.weekComplete) {
    return (
      <Banner tone="info" title={t('runningTitle', { week: isoWeek })}>
        {t('runningBody')}
        {pending}
      </Banner>
    );
  }
  if (overview.readyToApprove === 0 && overview.employeesWithPendingCorrections === 0) return null;
  return (
    <Banner tone="info" title={t('completeTitle', { week: isoWeek })}>
      {t('completeBody', { count: overview.readyToApprove })}
      {pending}
    </Banner>
  );
}
