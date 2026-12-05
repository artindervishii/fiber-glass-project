'use client';

import { ChevronLeft, ChevronRight, MapPinned, Users } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { addDaysIso, type IsoDate, todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState, NoResults } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { FilterBar } from '@/components/table/FilterBar';
import type { useQueryParams } from '@/features/employees/useQueryParams';
import { datesBetween, isWeekend } from '@/features/leave/leaveView';
import { useFormat } from '@/features/reports/format';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import {
  type SiteReportCoverageDay,
  type SiteReportCoverageResponse,
  siteReportRoutes,
  useSiteReportCoverage,
} from './api';
import { ProjectFilter, useWindowAtLeast } from './filters';
import {
  COVERAGE_MARKER,
  type CoverageSpan,
  type CoverageState,
  coveragePeriod,
  coverageState,
  weekParam,
} from './view';

/** The two-week grid is offered from 1440 px, where 14 days fit beside the sidebar. */
const TWO_WEEKS_FROM_PX = 1440;
type Row = SiteReportCoverageResponse['items'][number];

/** Coverage: job sites by days for one week (two on wide screens), so a missing report stands out. */
export function CoverageView({ params }: { params: ReturnType<typeof useQueryParams> }) {
  const t = useTranslations('siteReports.coverage');
  const tNav = useTranslations('shell.nav');
  const tPage = useTranslations('siteReports');
  const format = useFormat();
  const timeZone = useTimeZone() ?? 'UTC';
  const today = todayIn(timeZone);
  const wide = useWindowAtLeast(TWO_WEEKS_FROM_PX);
  const projectId = params.get('project');
  const week = weekParam(params.get('week'), today);
  const thisWeek = weekParam(undefined, today);
  const span: CoverageSpan = wide && params.get('span') === '14' ? 14 : 7;
  const period = coveragePeriod(week, span);
  const coverage = useSiteReportCoverage(period.from, period.to, projectId);
  const dates = useMemo(() => datesBetween(period.from, period.to), [period.from, period.to]);
  const label = format.range(period.from, period.to);

  const setWeek = (monday: IsoDate) => params.set({ week: monday === thisWeek ? undefined : monday });

  if (coverage.error instanceof ApiError && coverage.error.status === 403) {
    return <PermissionDenied area={tNav('siteReports')}>{tPage('denied')}</PermissionDenied>;
  }

  return (
    <Card flush>
      <div className="border-b border-admin-border-default px-12 py-12 tablet:px-16">
        <FilterBar
          filters={<ProjectFilter value={projectId} onChange={(next) => params.set({ project: next })} />}
          actions={
            <>
              <div className="flex items-center gap-4">
                <IconButton
                  label={t('previousWeek')}
                  icon={<ChevronLeft strokeWidth={1.75} />}
                  onClick={() => setWeek(addDaysIso(week, -7))}
                />
                {/* The server and the browser space the range differently (thin or normal spaces); same text. */}
                <span
                  aria-live="polite"
                  suppressHydrationWarning
                  className="min-w-[10rem] px-4 text-center fga-body-strong text-text-primary tabular-nums"
                >
                  {label}
                </span>
                <IconButton
                  label={t('nextWeek')}
                  icon={<ChevronRight strokeWidth={1.75} />}
                  onClick={() => setWeek(addDaysIso(week, 7))}
                />
              </div>
              <Button variant="ghost" onClick={() => setWeek(thisWeek)} disabled={week === thisWeek}>
                {t('thisWeek')}
              </Button>
              {wide ? (
                <SegmentedControl<'7' | '14'>
                  aria-label={t('span')}
                  value={span === 14 ? '14' : '7'}
                  onValueChange={(next) => params.set({ span: next === '14' ? next : undefined })}
                  options={[
                    { value: '7', label: t('oneWeek') },
                    { value: '14', label: t('twoWeeks') },
                  ]}
                />
              ) : null}
            </>
          }
        />
      </div>
      {coverage.isPending ? (
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-8 p-16">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-36 w-full" />
          ))}
        </div>
      ) : coverage.isError ? (
        <div className="p-16">
          <ErrorState
            error={coverage.error}
            title={t('failed')}
            onRetry={() => void coverage.refetch()}
            retrying={coverage.isRefetching}
          />
        </div>
      ) : coverage.data.items.length === 0 ? (
        <div className="p-16">
          {projectId ? (
            <NoResults onClear={() => params.set({ project: undefined })}>{t('emptyFiltered')}</NoResults>
          ) : (
            <EmptyState icon={<MapPinned strokeWidth={1.75} />} title={t('emptyTitle')}>
              {t('emptyBody')}
            </EmptyState>
          )}
        </div>
      ) : (
        <div aria-busy={coverage.isFetching && coverage.isPlaceholderData}>
          <CoverageGrid
            label={t('gridLabel', { period: label })}
            dates={dates}
            rows={coverage.data.items}
            today={today}
            compact={span === 14}
          />
        </div>
      )}
      <Legend />
    </Card>
  );
}

function CoverageGrid({
  label,
  dates,
  rows,
  today,
  compact,
}: {
  label: string;
  dates: readonly IsoDate[];
  rows: readonly Row[];
  today: IsoDate;
  /** Two weeks: each day shows its marker and crew count; the state's name is in the legend and the cell's label. */
  compact: boolean;
}) {
  const t = useTranslations('siteReports.coverage');
  const formatter = useFormatter();
  const nameWidth = 12;
  const dayWidth = compact ? 4.25 : 6;
  return (
    // Relative: the screen-reader texts in the cells are absolutely positioned and would otherwise widen the page.
    <div className="relative overflow-x-auto">
      <table
        aria-label={label}
        className="w-full table-fixed border-collapse"
        style={{ minWidth: `${nameWidth + dates.length * dayWidth}rem` }}
      >
        <colgroup>
          <col style={{ width: `${nameWidth}rem` }} />
          {dates.map((date) => (
            <col key={date} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-admin-border-default">
            <th
              scope="col"
              className="sticky left-0 z-10 border-r border-admin-border-default bg-surface-default px-16 py-8 text-left fga-label text-admin-text-tertiary"
            >
              {t('jobSite')}
            </th>
            {dates.map((date) => {
              const day = new Date(`${date}T00:00:00Z`);
              const muted = isWeekend(date);
              return (
                <th
                  key={date}
                  scope="col"
                  className={cn(
                    'px-0 py-6 text-center fga-caption font-normal tabular-nums',
                    muted ? 'bg-surface-sunken text-admin-text-tertiary' : 'text-admin-text-secondary',
                  )}
                >
                  <span className="block">
                    {formatter.dateTime(day, { weekday: 'short', timeZone: 'UTC' })}
                  </span>
                  <span
                    className={cn(
                      'mx-auto mt-2 flex h-20 w-fit min-w-20 items-center justify-center rounded-full px-4 fga-body-strong',
                      date === today
                        ? 'bg-action-primary text-action-on-primary'
                        : muted
                          ? 'text-admin-text-tertiary'
                          : 'text-text-primary',
                    )}
                  >
                    {formatter.dateTime(day, { day: 'numeric', timeZone: 'UTC' })}
                  </span>
                  {date === today ? <span className="sr-only">{t('today')}</span> : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const days = new Map(row.days.map((day) => [day.date, day]));
            return (
              <tr key={row.jobSite.id} className="border-b border-admin-border-default last:border-b-0">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-admin-border-default bg-surface-default px-16 py-6 text-left font-normal"
                >
                  {/* Up to two lines: names often share a long prefix ("FTTH Leipzig-Gohlis · Lot 3"). */}
                  <span
                    className="line-clamp-2 fga-body-strong break-words text-text-primary"
                    title={row.jobSite.name}
                  >
                    {row.jobSite.name}
                  </span>
                  {row.project ? (
                    <span
                      className="block truncate fga-caption text-admin-text-tertiary"
                      title={row.project.name}
                    >
                      {row.project.name}
                    </span>
                  ) : null}
                </th>
                {dates.map((date) => (
                  <CoverageCell
                    key={date}
                    site={row.jobSite.name}
                    date={date}
                    day={days.get(date)}
                    today={today}
                    compact={compact}
                  />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CoverageCell({
  site,
  date,
  day,
  today,
  compact,
}: {
  site: string;
  date: IsoDate;
  day: SiteReportCoverageDay | undefined;
  today: IsoDate;
  compact: boolean;
}) {
  const t = useTranslations('siteReports.coverage');
  const format = useFormat();
  const state = coverageState(day, today);
  const shade = isWeekend(date) ? 'bg-surface-sunken' : undefined;
  if (state === 'EMPTY' || !day) {
    return (
      <td className={shade}>
        <span className="sr-only">{t('state.EMPTY')}</span>
      </td>
    );
  }
  const crew = t('crew', { count: day.crewCount });
  const description = t('cellLabel', { site, day: format.dayFull(date), state: t(`state.${state}`), crew });
  const content = <CellContent state={state} crewCount={day.crewCount} compact={compact} />;
  return (
    <td className={cn('p-2', shade)}>
      {day.reportId ? (
        <Link
          href={siteReportRoutes.report(day.reportId)}
          aria-label={t('openReport', { description })}
          title={description}
          className="flex min-h-40 flex-col justify-center gap-2 rounded-control px-6 py-4 outline-none hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring"
        >
          {content}
        </Link>
      ) : (
        <div title={description} className="flex min-h-40 flex-col justify-center gap-2 px-6 py-4">
          <span className="sr-only">{description}</span>
          <span aria-hidden className="flex flex-col gap-2">
            {content}
          </span>
        </div>
      )}
    </td>
  );
}

function CellContent({
  state,
  crewCount,
  compact,
}: {
  state: Exclude<CoverageState, 'EMPTY'>;
  crewCount: number;
  compact: boolean;
}) {
  const t = useTranslations('siteReports.coverage');
  const format = useFormat();
  const marker = COVERAGE_MARKER[state];
  return (
    <>
      <StatusMark
        tone={marker.tone}
        icon={marker.icon}
        hollow={marker.hollow}
        className="min-w-0 fga-caption [&>span:last-child]:truncate"
      >
        {compact ? (
          <span className="sr-only">{t(`state.${state}`)}</span>
        ) : (
          <span>{t(`short.${state}`)}</span>
        )}
      </StatusMark>
      {crewCount > 0 ? (
        <span className="inline-flex items-center gap-4 fga-caption text-admin-text-tertiary tabular-nums">
          <Users aria-hidden className="size-12 shrink-0" strokeWidth={1.75} />
          {format.number(crewCount)}
        </span>
      ) : null}
    </>
  );
}

function Legend() {
  const t = useTranslations('siteReports.coverage.legend');
  const states = ['SUBMITTED', 'DRAFT', 'MISSING', 'DUE'] as const;
  return (
    <div className="flex flex-col gap-8 border-t border-admin-border-default px-16 py-12">
      <h3 className="sr-only">{t('title')}</h3>
      <ul className="flex flex-wrap items-center gap-x-16 gap-y-8 fga-caption text-admin-text-tertiary">
        {states.map((state) => {
          const marker = COVERAGE_MARKER[state];
          return (
            <li key={state}>
              <StatusMark
                tone={marker.tone}
                icon={marker.icon}
                hollow={marker.hollow}
                className="fga-caption text-admin-text-secondary"
              >
                {t(state)}
              </StatusMark>
            </li>
          );
        })}
        <li className="inline-flex items-center gap-6 text-admin-text-secondary">
          <Users aria-hidden className="size-12 shrink-0" strokeWidth={1.75} />
          {t('crew')}
        </li>
        <li className="text-admin-text-secondary">{t('empty')}</li>
      </ul>
    </div>
  );
}
