'use client';

import { CircleAlert, ClipboardCheck, Plus, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { Checkbox } from '@/components/form/Choice';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { EmptyValue, NumberCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { ChoiceFilter } from '@/features/employees/ChoiceFilter';
import { useQueryParams, useSearchParam } from '@/features/employees/useQueryParams';
import { useFormat } from '@/features/reports/format';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { BRIEFING_STATUSES, type BriefingStatus, type BriefingSummary, useBriefings } from './api';
import { BriefingStatusMark, ProgressMeter } from './parts';
import { briefingRoutes } from './routes';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** Whether the account may open the briefing pages (UI only; the backend checks every request). */
export function useCanSeeBriefings(): boolean {
  const can = useCan();
  return can('briefings.read', 'TEAM') || can('briefings.manage');
}

/** Safety briefings: every briefing with its confirmation progress; drafts, published and archived ones. */
export function Briefings() {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  if (!useCanSeeBriefings()) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <BriefingList />;
}

function BriefingList() {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const canManage = useCan()('briefings.manage');
  // Filters and page live in the address, so Back, reload and the dashboard's link keep them.
  const params = useQueryParams();
  const status = oneOf(params.get('status'), BRIEFING_STATUSES);
  const overdueOnly = params.get('overdue') === '1';
  const search = useSearchParam(params);
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const setFilter = (changes: Record<string, string | number | undefined>) =>
    params.set({ ...changes, page: undefined });
  const list = useBriefings({ status, q: search.applied || undefined, overdueOnly, page, size });

  const filtered = Boolean(status || overdueOnly || search.applied);
  const clearFilters = () => {
    search.setText('');
    setFilter({ status: undefined, overdue: undefined, q: undefined });
  };

  const columns = useMemo(() => {
    const helper = dataTableColumns<BriefingSummary>();
    return helper.columns([
      helper.accessor('title', {
        header: t('columns.briefing'),
        cell: ({ row }) => {
          const briefing = row.original;
          const secondary = briefing.repeatEveryMonths ? (
            <span className="inline-flex items-center gap-4">
              <Repeat aria-hidden className="size-12" strokeWidth={1.75} />
              {t('repeatsEvery', { count: briefing.repeatEveryMonths })}
            </span>
          ) : briefing.publishedAt ? (
            t('publishedOn', { date: format.dayOf(briefing.publishedAt) })
          ) : (
            t('savedOn', { date: format.dayOf(briefing.updatedAt) })
          );
          return (
            <TwoLineCell
              primary={<span className="fga-body-strong">{briefing.title}</span>}
              secondary={secondary}
            />
          );
        },
        meta: { className: 'w-[36%] max-w-0' },
      }),
      helper.accessor('status', {
        header: t('columns.status'),
        cell: ({ row }) => <BriefingStatusMark status={row.original.status} />,
      }),
      helper.accessor('dueOn', {
        header: t('columns.due'),
        cell: ({ row }) => {
          const late = row.original.status === 'PUBLISHED' && row.original.overdue > 0;
          return (
            <span
              className={cn(
                'inline-flex items-center gap-4 whitespace-nowrap tabular-nums',
                late && 'fga-body-strong text-status-danger-text',
              )}
            >
              {late ? <CircleAlert aria-hidden className="size-12 shrink-0" strokeWidth={2.25} /> : null}
              {format.date(row.original.dueOn)}
              {late ? <span className="sr-only">{t('overdueHint')}</span> : null}
            </span>
          );
        },
      }),
      helper.display({
        id: 'progress',
        header: t('columns.confirmed'),
        cell: ({ row }) =>
          row.original.status === 'DRAFT' ? (
            <EmptyValue label={t('notPublished')} />
          ) : (
            <ProgressMeter
              confirmed={row.original.confirmed}
              recipients={row.original.recipients}
              label={t('columns.confirmed')}
            />
          ),
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.accessor('overdue', {
        header: t('columns.overdue'),
        meta: { align: 'right', className: 'hidden laptop:table-cell' },
        cell: ({ row }) =>
          row.original.status === 'DRAFT' ? (
            <EmptyValue label={t('notPublished')} />
          ) : (
            <NumberCell strong={row.original.overdue > 0}>
              <span className={cn(row.original.overdue > 0 && 'text-status-danger-text')}>
                {format.number(row.original.overdue)}
              </span>
            </NumberCell>
          ),
      }),
    ]);
  }, [format, t]);

  if (list.error instanceof ApiError && list.error.status === 403) {
    return (
      <PageBody>
        <PageHeader title={t('title')} />
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }

  const newButton = (
    <Button asChild variant="primary" size="large">
      <Link href={briefingRoutes.create()}>
        <Plus aria-hidden strokeWidth={1.75} />
        {t('newBriefing')}
      </Link>
    </Button>
  );

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={canManage ? newButton : undefined}
      />
      <Card flush>
        <DataTable
          label={t('title')}
          toolbar={
            <FilterBar
              search={{ value: search.text, onValueChange: search.setText, label: t('filters.search') }}
              filters={
                <>
                  <ChoiceFilter
                    label={t('filters.status')}
                    value={status}
                    options={BRIEFING_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
                    onChange={(next) => setFilter({ status: next as BriefingStatus | undefined })}
                  />
                  <Checkbox
                    checked={overdueOnly}
                    onCheckedChange={(checked) => setFilter({ overdue: checked ? '1' : undefined })}
                    label={t('filters.overdueOnly')}
                  />
                </>
              }
              onClearAll={filtered ? clearFilters : undefined}
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(row) => router.push(briefingRoutes.briefing(row.id))}
          page={list.data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
          itemsLabel={(total) => t('items', { count: total })}
          loadingLabel={t('loading')}
          fetching={list.isFetching && list.isPlaceholderData}
          empty={
            filtered ? (
              <NoResults onClear={clearFilters}>{t('emptyFiltered')}</NoResults>
            ) : (
              <EmptyState
                icon={<ClipboardCheck strokeWidth={1.75} />}
                title={t('empty.title')}
                actions={canManage ? newButton : undefined}
              >
                {canManage ? t('empty.bodyManage') : t('empty.body')}
              </EmptyState>
            )
          }
        />
      </Card>
    </PageBody>
  );
}
