'use client';

import { FileDown, RefreshCw, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@/components/overlay/Menu';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { FailureBanner } from '@/features/notifications/parts';
import { useDebounced } from '@/features/search/api';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import {
  isRunning,
  type ReportExport,
  type ReportKey,
  useCancelExport,
  useDefinitions,
  useDeleteExport,
  useExports,
} from './api';
import { ReportsDenied, ReportsShell } from './Catalog';
import { DownloadButton, useExportRunner, useFailureText } from './Exporting';
import { useFormat } from './format';
import { ExportStatusMark, useFiltersText, usePeriodText, useReportText } from './reportText';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

/** `/reports/exports`: my exports of the last 30 days, newest first. */
export function ExportHistory() {
  const t = useTranslations('reports.history');
  const tCodes = useTranslations('errors.code');
  const format = useFormat();
  const text = useReportText();
  const period = usePeriodText();
  const filters = useFiltersText();
  const definitions = useDefinitions();
  const runner = useExportRunner();
  const retry = runner.run;
  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim(), 250);
  const [report, setReport] = useState<ReportKey>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<ReportExport>();
  const list = useExports({ report, search, page, size });
  const filtered = Boolean(search || report);
  // Stable: DataTable rebuilds its columns, and so every cell, when the row menu changes.
  const rowActions = useCallback(
    (item: ReportExport) => (
      <MenuItem
        danger
        icon={<Trash2 strokeWidth={1.75} />}
        disabled={isRunning(item.status)}
        onSelect={() => setDeleting(item)}
      >
        {t('delete')}
      </MenuItem>
    ),
    [t],
  );

  const columns = useMemo(() => {
    const helper = dataTableColumns<ReportExport>();
    return helper.columns([
      helper.display({
        id: 'file',
        header: t('columns.file'),
        cell: ({ row }) => {
          const item = row.original;
          const details = [text.name(item.report)];
          if (item.rowCount !== undefined)
            details.push(t('rows', { count: item.rowCount, rows: format.number(item.rowCount) }));
          if (item.sizeBytes !== undefined) details.push(format.bytes(item.sizeBytes));
          return (
            <TwoLineCell
              primary={
                <span className="fga-body-strong break-all">{item.fileName ?? text.name(item.report)}</span>
              }
              secondary={details.join(' · ')}
            />
          );
        },
        meta: { className: 'max-w-0 w-[34%]' },
      }),
      helper.display({
        id: 'period',
        header: t('columns.period'),
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="tabular-nums">{period(row.original.parameters)}</span>}
            secondary={filters(row.original.parameters)}
          />
        ),
        meta: { className: 'hidden laptop:table-cell max-w-0 w-[22%]' },
      }),
      helper.display({
        id: 'created',
        header: t('columns.created'),
        cell: ({ row }) => (
          <TwoLineCell
            primary={
              <span className="whitespace-nowrap tabular-nums">{format.moment(row.original.createdAt)}</span>
            }
            secondary={row.original.scheduleId ? t('scheduled') : t('byYou')}
          />
        ),
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => {
          const item = row.original;
          const note =
            item.status === 'READY'
              ? t('keptUntil', { date: format.dayOf(item.expiresAt) })
              : item.status === 'RUNNING' && item.expectedRows !== undefined
                ? t('progress', {
                    written: format.number(item.rowsWritten ?? 0),
                    expected: format.number(item.expectedRows),
                  })
                : item.status === 'FAILED' && item.failureCode
                  ? tCodes(item.failureCode)
                  : undefined;
          return (
            <span className="flex flex-col items-start gap-2">
              <ExportStatusMark status={item.status} />
              {note ? (
                <span className="fga-caption text-admin-text-tertiary tabular-nums">{note}</span>
              ) : null}
            </span>
          );
        },
      }),
      helper.display({
        id: 'action',
        header: () => <span className="sr-only">{t('columns.action')}</span>,
        cell: ({ row }) => {
          const item = row.original;
          if (item.status === 'READY') return <DownloadButton item={item} />;
          if (item.status === 'FAILED') {
            return (
              <Button
                variant="outline"
                size="small"
                icon={<RefreshCw strokeWidth={1.75} />}
                onClick={() =>
                  retry({
                    report: item.report,
                    parameters: item.parameters,
                    ...(item.columns ? { columns: item.columns } : {}),
                    format: item.format,
                    ...(item.includeTotals ? { includeTotals: true } : {}),
                  })
                }
              >
                {t('tryAgain')}
              </Button>
            );
          }
          if (isRunning(item.status)) return <CancelButton item={item} />;
          return null;
        },
        meta: { align: 'right', className: 'w-0 whitespace-nowrap' },
      }),
    ]);
  }, [filters, format, period, retry, t, tCodes, text]);

  if (list.error instanceof ApiError && list.error.status === 403) return <ReportsDenied />;

  const clear = () => {
    setQuery('');
    setReport(undefined);
    setPage(0);
  };

  return (
    <ReportsShell
      tab="exports"
      actions={
        <Button asChild variant="primary">
          <Link href={'/reports' as Route}>{t('newExport')}</Link>
        </Button>
      }
    >
      <Card flush>
        <DataTable
          label={t('label')}
          toolbar={
            <FilterBar
              search={{
                value: query,
                onValueChange: (next) => {
                  setQuery(next);
                  setPage(0);
                },
                label: t('search'),
              }}
              filters={
                <span className="inline-flex">
                  <Menu>
                    <MenuTrigger asChild>
                      <FilterChip label={t('report')} value={report ? text.name(report) : undefined} />
                    </MenuTrigger>
                    <MenuContent align="start" label={t('report')}>
                      <MenuRadioGroup
                        value={report ?? ''}
                        onValueChange={(next) => {
                          setReport(definitions.data?.find((item) => item.key === next)?.key);
                          setPage(0);
                        }}
                      >
                        {(definitions.data ?? []).map((item) => (
                          <MenuRadioItem key={item.key} value={item.key}>
                            {text.name(item.key)}
                          </MenuRadioItem>
                        ))}
                      </MenuRadioGroup>
                    </MenuContent>
                  </Menu>
                  {report ? (
                    <FilterChipClear
                      label={t('report')}
                      onClear={() => {
                        setReport(undefined);
                        setPage(0);
                      }}
                    />
                  ) : null}
                </span>
              }
              onClearAll={filtered ? clear : undefined}
              actions={<span className="fga-caption text-admin-text-tertiary">{t('keptNote')}</span>}
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          page={list.data}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setSize(next);
            setPage(0);
          }}
          itemsLabel={(total) => t('items', { count: total })}
          loadingLabel={t('loading')}
          fetching={list.isFetching && list.isPlaceholderData}
          rowActions={rowActions}
          empty={
            filtered ? (
              <NoResults onClear={clear}>{t('noResults')}</NoResults>
            ) : (
              <EmptyState
                icon={<FileDown strokeWidth={1.75} />}
                title={t('emptyTitle')}
                actions={
                  <Button asChild variant="primary">
                    <Link href={'/reports' as Route}>{t('openReports')}</Link>
                  </Button>
                }
              >
                {t('emptyBody')}
              </EmptyState>
            )
          }
        />
      </Card>
      {runner.dialog}
      {deleting ? <DeleteExportDialog item={deleting} onClose={() => setDeleting(undefined)} /> : null}
    </ReportsShell>
  );
}

function CancelButton({ item }: { item: ReportExport }) {
  const t = useTranslations('reports.history');
  const failure = useFailureText();
  const cancel = useCancelExport();
  return (
    <Button
      variant="ghost"
      size="small"
      icon={<X strokeWidth={1.75} />}
      loading={cancel.isPending}
      onClick={() =>
        cancel.mutate(item.id, {
          onSuccess: () => notify.success(t('cancelled')),
          onError: (error) => {
            // CONFLICT: it finished in the meantime; the list shows how.
            if (!(error instanceof ApiError && error.isConflict)) {
              notify.error(t('cancelFailed', { reason: failure(error) }));
            }
          },
        })
      }
    >
      {t('cancel')}
    </Button>
  );
}

function DeleteExportDialog({ item, onClose }: { item: ReportExport; onClose: () => void }) {
  const t = useTranslations('reports.history');
  const text = useReportText();
  const remove = useDeleteExport();
  const name = item.fileName ?? text.name(item.report);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('deleteTitle')}
      tone="danger"
      confirmLabel={t('delete')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(item.id, {
          onSuccess: () => {
            notify.success(t('deleted'));
            onClose();
          },
        })
      }
    >
      <p className="break-all">{t('deleteBody', { name })}</p>
      {remove.error ? <FailureBanner title={t('deleteFailed')} error={remove.error} /> : null}
    </ConfirmDialog>
  );
}
