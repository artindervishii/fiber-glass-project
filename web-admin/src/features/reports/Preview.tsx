'use client';

import { ChevronDown, ChevronLeft, Download, FileText } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone, useTranslations } from 'next-intl';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/overlay/Menu';
import { ApiError } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { WeekNotice } from './ApprovalWeeks';
import {
  type ReportColumn,
  type ReportDefinition,
  type ReportKey,
  type ReportPreview,
  useDefinitions,
  usePreview,
} from './api';
import { ReportsDenied } from './Catalog';
import { useExportRunner } from './Exporting';
import { useFormat } from './format';
import { RecordSkeleton } from './parts';
import { usePeriodText, useReportText, useTotalDuration, useWeeksLabel } from './reportText';
import {
  approvalNotice,
  configureHref,
  exportBody,
  FORMATS,
  periodKind,
  previewBody,
  type ReportSettings,
  settingsFromQuery,
} from './reportView';

type Query = Record<string, string | string[] | undefined>;

/** The totals the tiles show first, when the report has them; then any other, in catalog order. */
const TILE_ORDER = [
  'workedMinutes',
  'overtimeMinutes',
  'creditedMinutes',
  'targetMinutes',
  'breakMinutes',
  'workingDays',
  'usedDays',
  'remainingDays',
];
const MAX_TILES = 5;

const NUMERIC = new Set<ReportColumn['type']>(['MINUTES', 'DAYS', 'NUMBER']);

/** `/reports/{report}/preview`: the first rows and the whole report's totals, then export. */
export function ReportPreviewPage({ reportKey, query }: { reportKey: ReportKey; query: Query }) {
  const t = useTranslations('reports');
  const viewerZone = useTimeZone() ?? 'UTC';
  const definitions = useDefinitions();
  if (definitions.isPending) return <RecordSkeleton label={t('preview.loading')} />;
  if (definitions.isError) {
    if (definitions.error instanceof ApiError && definitions.error.status === 403) return <ReportsDenied />;
    return (
      <PageBody>
        <PageHeader title={t('title')} />
        <ErrorState error={definitions.error} onRetry={() => void definitions.refetch()} />
      </PageBody>
    );
  }
  const definition = definitions.data.find((item) => item.key === reportKey);
  if (!definition) return <ReportsDenied />;
  return (
    <PreviewView
      definition={definition}
      settings={settingsFromQuery(definition, query, todayIn(viewerZone))}
    />
  );
}

function PreviewView({ definition, settings }: { definition: ReportDefinition; settings: ReportSettings }) {
  const t = useTranslations('reports');
  const tp = useTranslations('reports.preview');
  const text = useReportText();
  const periodText = usePeriodText();
  const runner = useExportRunner();
  const preview = usePreview(previewBody(settings));
  const name = text.name(definition.key);
  const hasPeriod = periodKind(definition) !== 'NONE';
  const otherFormats = FORMATS.filter(
    (value) => value !== settings.format && definition.formats.includes(value),
  );

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: t('title'), href: '/reports' as Route },
          { label: name, href: configureHref(settings) as Route },
          { label: tp('crumb') },
        ]}
        title={hasPeriod ? tp('title', { report: name, period: periodText(settings.parameters) }) : name}
        description={
          settings.parameters.approval === 'APPROVED_ONLY' ? tp('descriptionApproved') : tp('description')
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={configureHref(settings) as Route}>
                <ChevronLeft aria-hidden strokeWidth={1.75} />
                {tp('change')}
              </Link>
            </Button>
            <span className="inline-flex items-center gap-4">
              <Button
                variant="primary"
                icon={<Download strokeWidth={1.75} />}
                loading={runner.starting}
                onClick={() => runner.run(exportBody(settings))}
              >
                {tp('exportAs', { format: text.formatName(settings.format) })}
              </Button>
              {otherFormats.length > 0 ? (
                <Menu>
                  <MenuTrigger asChild>
                    <IconButton label={tp('otherFormats')} icon={<ChevronDown strokeWidth={1.75} />} />
                  </MenuTrigger>
                  <MenuContent align="end" label={tp('otherFormats')}>
                    {otherFormats.map((value) => (
                      <MenuItem key={value} onSelect={() => runner.run(exportBody(settings, value))}>
                        {tp('exportAs', { format: text.formatName(value) })}
                      </MenuItem>
                    ))}
                  </MenuContent>
                </Menu>
              ) : null}
            </span>
          </>
        }
      />
      {preview.isPending ? (
        <div role="status" aria-label={tp('loading')} className="flex flex-col gap-16">
          <div className="grid grid-cols-2 gap-12 tablet:gap-16 laptop:grid-cols-3 desktop:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <StatCard key={index} label="" value="" loading />
            ))}
          </div>
          <Card flush>
            <div className="flex flex-col gap-12 p-16">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-16 w-full" />
              ))}
            </div>
          </Card>
        </div>
      ) : preview.isError ? (
        <ErrorState
          error={preview.error}
          onRetry={() => void preview.refetch()}
          retrying={preview.isFetching}
          title={tp('failedTitle')}
        />
      ) : (
        <PreviewResult definition={definition} settings={settings} preview={preview.data} />
      )}
      {runner.dialog}
    </PageBody>
  );
}

function PreviewResult({
  definition,
  settings,
  preview,
}: {
  definition: ReportDefinition;
  settings: ReportSettings;
  preview: ReportPreview;
}) {
  const tp = useTranslations('reports.preview');
  const text = useReportText();
  const format = useFormat();
  const periodText = usePeriodText();
  const weeksLabel = useWeeksLabel();
  const totalDuration = useTotalDuration();
  const { summary } = preview;
  const typeOf = new Map(definition.columns.map((column) => [column.key, column.type]));
  const totalText = (column: string, value: number) =>
    typeOf.get(column) === 'MINUTES' ? totalDuration(value) : format.number(value);

  const tiles: { key: string; label: string; value: string; caption?: string }[] = [];
  if (periodKind(definition) !== 'NONE') {
    const notice = preview.approvalWeeks ? approvalNotice(preview.approvalWeeks) : undefined;
    tiles.push({
      key: 'period',
      label: tp('tiles.period'),
      value: periodText(settings.parameters),
      caption: notice
        ? notice.approved.length > 0
          ? tp('tiles.approvedWeeks', { weeks: weeksLabel(notice.approved) })
          : tp('tiles.noApprovedWeeks')
        : undefined,
    });
  }
  if (summary.employees !== undefined) {
    tiles.push({
      key: 'employees',
      label: tp('tiles.employees'),
      value: format.number(summary.employees),
      caption: summary.teams !== undefined ? tp('tiles.teams', { count: summary.teams }) : undefined,
    });
  }
  tiles.push({ key: 'rows', label: tp('tiles.rows'), value: format.number(summary.rows) });
  const ranked = [...summary.totals].sort((a, b) => {
    const rank = (column: string) => {
      const index = TILE_ORDER.indexOf(column);
      return index < 0 ? TILE_ORDER.length : index;
    };
    return rank(a.column) - rank(b.column);
  });
  for (const total of ranked.slice(0, Math.max(0, MAX_TILES - tiles.length))) {
    tiles.push({
      key: total.column,
      label: text.column(total.column),
      value: totalText(total.column, total.value),
      caption:
        typeOf.get(total.column) === 'MINUTES' && settings.parameters.approval
          ? text.approval(settings.parameters.approval)
          : undefined,
    });
  }

  const counted = [...new Set(summary.counts.map((count) => count.column))];
  const totals = new Map(summary.totals.map((total) => [total.column, total.value]));
  const shown = preview.rows.length;
  const all = preview.totalRows ?? summary.rows;

  return (
    <div className="flex flex-col gap-16">
      <div className="grid grid-cols-2 gap-12 tablet:gap-16 laptop:grid-cols-3 desktop:grid-cols-5">
        {tiles.map((tile) => (
          <StatCard
            key={tile.key}
            // Two tiles a row on phones and tablets; the period's longer value gets the whole row.
            className={tile.key === 'period' ? 'col-span-2 laptop:col-span-1' : undefined}
            label={tile.label}
            value={<span className="tabular-nums">{tile.value}</span>}
            caption={tile.caption}
          />
        ))}
      </div>
      {preview.approvalWeeks ? <WeekNotice weeks={preview.approvalWeeks} tone="info" /> : null}
      <Card
        flush
        title={
          preview.truncated
            ? tp('tableTruncated', { shown: format.number(shown), total: format.number(all) })
            : tp('table', { count: all, total: format.number(all) })
        }
        description={
          counted.length > 0 ? (
            <span className="flex flex-col">
              {counted.map((column) => (
                <span key={column} className="tabular-nums">
                  {`${text.column(column)}: `}
                  {summary.counts
                    .filter((count) => count.column === column)
                    .map(
                      (count) =>
                        `${text.cell({ key: column, type: 'TEXT' }, count.value)} ${format.number(count.rows)}`,
                    )
                    .join(' · ')}
                </span>
              ))}
            </span>
          ) : undefined
        }
      >
        {shown === 0 ? (
          <EmptyState
            icon={<FileText strokeWidth={1.75} />}
            title={tp('emptyTitle')}
            actions={
              <Button asChild variant="outline">
                <Link href={configureHref(settings) as Route}>{tp('change')}</Link>
              </Button>
            }
          >
            {tp('emptyBody')}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tp('tableLabel')}>
            <table className="w-full border-collapse fga-body-default">
              <thead>
                <tr className="border-b border-admin-border-default">
                  {preview.columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(
                        'h-table-row-compact px-12 fga-label whitespace-nowrap text-admin-text-tertiary first:pl-16 last:pr-16',
                        NUMERIC.has(column.type) ? 'text-right' : 'text-left',
                      )}
                    >
                      {text.column(column.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row, index) => (
                  <tr key={index} className="border-b border-admin-border-default last:border-b-0">
                    {preview.columns.map((column, cellIndex) => (
                      <td
                        key={column.key}
                        className={cn(
                          'h-table-row-compact px-12 whitespace-nowrap text-text-primary first:pl-16 last:pr-16',
                          NUMERIC.has(column.type) && 'text-right tabular-nums',
                          (column.type === 'DATE' || column.type === 'DATETIME') && 'tabular-nums',
                        )}
                      >
                        {text.cell(column, row[cellIndex])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {summary.totals.some((total) =>
                preview.columns.some((column) => column.key === total.column),
              ) ? (
                <tfoot>
                  <tr className="border-t border-admin-border-strong">
                    {preview.columns.map((column, cellIndex) => {
                      const value = totals.get(column.key);
                      return (
                        <td
                          key={column.key}
                          className={cn(
                            'h-table-row-compact px-12 fga-body-strong whitespace-nowrap text-text-primary first:pl-16 last:pr-16',
                            value !== undefined && 'text-right tabular-nums',
                          )}
                        >
                          {value !== undefined
                            ? totalText(column.key, value)
                            : cellIndex === 0
                              ? summary.employees !== undefined
                                ? tp('totalEmployees', { count: summary.employees })
                                : tp('total')
                              : null}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
