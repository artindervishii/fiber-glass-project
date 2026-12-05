'use client';

import { NotebookPen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { DateRangePicker } from '@/components/date/DateRangePicker';
import { type DateRange, isIsoDate } from '@/components/date/dates';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { Checkbox } from '@/components/form/Choice';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { EmptyValue, NumberCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { type ActiveFilter, FilterBar } from '@/components/table/FilterBar';
import { useQueryParams, useSearchParam } from '@/features/employees/useQueryParams';
import { useFormat } from '@/features/reports/format';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE, fromSortParam, type SortState } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  SITE_REPORT_STATUSES,
  type SiteReportSort,
  type SiteReportSummaryResponse,
  siteReportRoutes,
  useSiteReports,
} from './api';
import { CoverageView } from './Coverage';
import { JobSiteFilter, ProjectFilter, StatusFilter } from './filters';
import { IssueFlag, ReportStatus } from './parts';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

type View = 'reports' | 'coverage';
const SORT_FIELDS: readonly SiteReportSort[] = ['date'];
const DEFAULT_SORT: SortState<SiteReportSort> = { field: 'date', direction: 'desc' };

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/**
 * Site reports: the daily reports supervisors write in the app, as a list with filters (Reports) or as a grid of
 * job sites by days that shows where a report is missing (Coverage). The view and its filters live in the address.
 */
export function SiteReportsPage() {
  const t = useTranslations('siteReports');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('sitereports.read')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('siteReports')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <SiteReports />;
}

function SiteReports() {
  const t = useTranslations('siteReports');
  const params = useQueryParams();
  const view: View = params.get('view') === 'coverage' ? 'coverage' : 'reports';
  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <SegmentedControl<View>
            aria-label={t('views.label')}
            value={view}
            onValueChange={(next) =>
              // The project filter applies to both views; the rest belongs to the view it was set in.
              params.set({
                view: next === 'reports' ? undefined : next,
                site: undefined,
                status: undefined,
                from: undefined,
                to: undefined,
                obstructions: undefined,
                incidents: undefined,
                q: undefined,
                page: undefined,
                size: undefined,
                sort: undefined,
                week: undefined,
                span: undefined,
              })
            }
            options={[
              { value: 'reports', label: t('views.reports') },
              { value: 'coverage', label: t('views.coverage') },
            ]}
          />
        }
      />
      {view === 'coverage' ? <CoverageView params={params} /> : <ReportsView params={params} />}
    </PageBody>
  );
}

function ReportsView({ params }: { params: ReturnType<typeof useQueryParams> }) {
  const t = useTranslations('siteReports');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const projectId = params.get('project');
  const jobSiteId = params.get('site');
  const status = oneOf(params.get('status'), SITE_REPORT_STATUSES);
  const from = params.get('from');
  const to = params.get('to');
  const period: DateRange | undefined =
    from && to && isIsoDate(from) && isIsoDate(to) && from <= to ? { from, to } : undefined;
  const obstructions = params.get('obstructions') === '1';
  const incidents = params.get('incidents') === '1';
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const sort = fromSortParam(params.get('sort'), SORT_FIELDS) ?? DEFAULT_SORT;
  const search = useSearchParam(params);
  /** Changes filters and starts again on the first page. */
  const setFilter = (changes: Record<string, string | number | undefined>) =>
    params.set({ ...changes, page: undefined });

  const list = useSiteReports({
    projectId,
    jobSiteId,
    from: period?.from,
    to: period?.to,
    status,
    hasObstructions: obstructions,
    hasIncidents: incidents,
    q: search.applied,
    page,
    size,
    sort,
  });

  const filtered = Boolean(
    projectId || jobSiteId || status || period || obstructions || incidents || search.applied,
  );
  const clearAll = () => {
    search.setText('');
    setFilter({
      project: undefined,
      site: undefined,
      status: undefined,
      from: undefined,
      to: undefined,
      obstructions: undefined,
      incidents: undefined,
      q: undefined,
    });
  };
  const active: ActiveFilter[] = [
    ...(obstructions
      ? [
          {
            key: 'obstructions',
            label: t('filters.withObstructions'),
            name: t('filters.withObstructions'),
            onRemove: () => setFilter({ obstructions: undefined }),
          },
        ]
      : []),
    ...(incidents
      ? [
          {
            key: 'incidents',
            label: t('filters.withIncidents'),
            name: t('filters.withIncidents'),
            onRemove: () => setFilter({ incidents: undefined }),
          },
        ]
      : []),
  ];

  const columns = useMemo(() => {
    const helper = dataTableColumns<SiteReportSummaryResponse>();
    return helper.columns([
      helper.accessor('date', {
        id: 'date',
        header: t('columns.date'),
        enableSorting: true,
        cell: ({ row }) => (
          <time dateTime={row.original.date} className="whitespace-nowrap tabular-nums">
            {format.day(row.original.date)}
          </time>
        ),
      }),
      helper.display({
        id: 'jobSite',
        header: t('columns.jobSite'),
        // Long job site names truncate (full name on hover), so the table fits from 1024 px.
        meta: { className: 'max-w-[15rem]' },
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span title={row.original.jobSite.name}>{row.original.jobSite.name}</span>}
            secondary={
              row.original.project ? (
                <span title={row.original.project.name}>{row.original.project.name}</span>
              ) : undefined
            }
          />
        ),
      }),
      helper.accessor('status', {
        header: t('columns.status'),
        enableSorting: false,
        cell: ({ row }) => <ReportStatus status={row.original.status} />,
      }),
      helper.display({
        id: 'author',
        header: t('columns.author'),
        meta: { className: 'max-w-[11rem]' },
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span title={row.original.author.displayName}>{row.original.author.displayName}</span>}
          />
        ),
      }),
      helper.accessor('crewCount', {
        header: t('columns.crew'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{format.number(row.original.crewCount)}</NumberCell>,
      }),
      helper.accessor('crewWorkedMinutes', {
        header: t('columns.crewHours'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{format.duration(row.original.crewWorkedMinutes)}</NumberCell>,
      }),
      helper.accessor('photoCount', {
        header: t('columns.photos'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => <NumberCell>{format.number(row.original.photoCount)}</NumberCell>,
      }),
      helper.display({
        id: 'issues',
        header: t('columns.issues'),
        cell: ({ row }) =>
          row.original.hasObstructions || row.original.hasIncidents ? (
            <span className="flex flex-col items-start gap-2">
              {row.original.hasObstructions ? <IssueFlag kind="obstructions" /> : null}
              {row.original.hasIncidents ? <IssueFlag kind="incidents" /> : null}
            </span>
          ) : (
            <EmptyValue label={t('flags.none')} />
          ),
      }),
    ]);
  }, [format, t]);

  if (list.error instanceof ApiError && list.error.status === 403) {
    return <PermissionDenied area={tNav('siteReports')}>{t('denied')}</PermissionDenied>;
  }

  return (
    <Card flush>
      <DataTable
        label={t('title')}
        toolbar={
          <FilterBar
            search={{ value: search.text, onValueChange: search.setText, label: t('filters.search') }}
            filters={
              <>
                <ProjectFilter
                  value={projectId}
                  onChange={(next) => setFilter({ project: next, site: undefined })}
                />
                <JobSiteFilter
                  projectId={projectId}
                  value={jobSiteId}
                  onChange={(next) => setFilter({ site: next })}
                />
                <StatusFilter value={status} onChange={(next) => setFilter({ status: next })} />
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
            moreFilters={
              <div className="flex flex-col gap-12">
                <Checkbox
                  checked={obstructions}
                  onCheckedChange={(checked) => setFilter({ obstructions: checked ? '1' : undefined })}
                  label={t('filters.withObstructions')}
                />
                <Checkbox
                  checked={incidents}
                  onCheckedChange={(checked) => setFilter({ incidents: checked ? '1' : undefined })}
                  label={t('filters.withIncidents')}
                />
              </div>
            }
            moreCount={active.length}
            active={active}
            onClearAll={filtered ? clearAll : undefined}
          />
        }
        columns={columns}
        data={list.data?.items ?? NO_ROWS}
        getRowId={(row) => row.id}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        onRowClick={(row) => router.push(siteReportRoutes.report(row.id))}
        sort={sort}
        onSortChange={(next) =>
          setFilter({
            sort:
              next && next.field === 'date' && next.direction !== DEFAULT_SORT.direction
                ? `date,${next.direction}`
                : undefined,
          })
        }
        page={list.data}
        onPageChange={(next) => params.set({ page: next || undefined })}
        onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
        itemsLabel={(total) => t('items', { count: total })}
        loadingLabel={t('loading')}
        fetching={list.isFetching && list.isPlaceholderData}
        empty={
          filtered ? (
            <NoResults query={search.applied || undefined} onClear={clearAll}>
              {t('emptyFiltered')}
            </NoResults>
          ) : (
            <EmptyState icon={<NotebookPen strokeWidth={1.75} />} title={t('emptyTitle')}>
              {t('emptyBody')}
            </EmptyState>
          )
        }
      />
    </Card>
  );
}
