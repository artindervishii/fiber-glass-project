'use client';

import { Download, FileSpreadsheet, FileText, Info } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { Dialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { recordRoutes } from '@/lib/routes/records';
import {
  type ExportRequest,
  exportFilePath,
  isRunning,
  type ReportExport,
  useCancelExport,
  useExport,
  useStartExport,
} from './api';
import { useFormat } from './format';
import { downloadThroughBff } from './lookups';
import { useFiltersText, usePeriodText, useReportText } from './reportText';
import { slugOf } from './reportView';

/*
 * Starting an export and following it: the backend writes the file in the background, and the dashboard polls
 * the export until it is ready, failed or cancelled. Progress, row counts, the file name and its size are the
 * backend's.
 */

/** An error's text with its problem reference, for a toast. */
export function useFailureText(): (error: unknown) => string {
  const t = useTranslations('common');
  const message = useErrorMessage();
  return useCallback(
    (error: unknown) => {
      const reference = error instanceof ApiError ? error.reference : undefined;
      return reference ? `${message(error)} ${t('errorDetails.reference', { reference })}` : message(error);
    },
    [message, t],
  );
}

const EXTENSIONS = { XLSX: 'xlsx', CSV: 'csv', PDF: 'pdf' } as const;

/** Downloads a ready export's file through the dashboard server; says so when the backend refuses. */
export function useDownloadExport(): (item: ReportExport) => Promise<void> {
  const t = useTranslations('reports.exporting');
  const failure = useFailureText();
  return useCallback(
    async (item: ReportExport) => {
      try {
        await downloadThroughBff(
          exportFilePath(item.id),
          item.fileName ?? `${slugOf(item.report)}.${EXTENSIONS[item.format]}`,
        );
      } catch (error) {
        notify.error(t('downloadFailed', { reason: failure(error) }));
      }
    },
    [failure, t],
  );
}

/** A download button that shows it is working while the file comes through the dashboard server. */
export function DownloadButton({
  item,
  variant = 'outline',
  size = 'small',
  children,
}: {
  item: ReportExport;
  variant?: 'outline' | 'primary';
  size?: 'small' | 'default';
  children?: ReactNode;
}) {
  const t = useTranslations('reports.exporting');
  const download = useDownloadExport();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      icon={<Download strokeWidth={1.75} />}
      loading={busy}
      onClick={() => {
        setBusy(true);
        void download(item).finally(() => setBusy(false));
      }}
    >
      {children ?? t('download')}
    </Button>
  );
}

/**
 * Starts exports and follows the latest one: the progress dialog while it is open, and a toast with Download
 * when an export the user sent to the background is done.
 */
export function useExportRunner() {
  const t = useTranslations('reports.exporting');
  const format = useFormat();
  const failure = useFailureText();
  const download = useDownloadExport();
  // The mutate function is stable; the mutation result object is new on every render.
  const { mutate: startExport, isPending: starting } = useStartExport();
  const [exportId, setExportId] = useState<string>();
  const [open, setOpen] = useState(false);
  const current = useExport(exportId);
  const told = useRef<string>(undefined);

  const item = current.data;
  useEffect(() => {
    if (!item || isRunning(item.status) || told.current === item.id) return;
    told.current = item.id;
    // The open dialog shows the outcome itself.
    if (open) return;
    if (item.status === 'READY') {
      notify.success(
        t('readyToast', { rows: format.number(item.rowCount ?? 0), size: format.bytes(item.sizeBytes ?? 0) }),
        { label: t('download'), onClick: () => void download(item) },
      );
    } else if (item.status === 'FAILED') {
      notify.error(t('failedToast'));
    }
  }, [download, format, item, open, t]);

  const run = useCallback(
    (body: ExportRequest) =>
      startExport(body, {
        onSuccess: (started) => {
          told.current = undefined;
          setExportId(started.id);
          setOpen(true);
        },
        onError: (error) => notify.error(t('startFailed', { reason: failure(error) })),
      }),
    [failure, startExport, t],
  );

  return {
    run,
    starting,
    dialog: item ? <ExportDialog item={item} open={open} onOpenChange={setOpen} /> : null,
  };
}

function ExportDialog({
  item,
  open,
  onOpenChange,
}: {
  item: ReportExport;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('reports.exporting');
  const tCodes = useTranslations('errors.code');
  const text = useReportText();
  const period = usePeriodText();
  const filters = useFiltersText();
  const format = useFormat();
  const failure = useFailureText();
  const cancel = useCancelExport();
  const running = isRunning(item.status);
  const FileIcon = item.format === 'PDF' ? FileText : FileSpreadsheet;

  const title =
    item.status === 'READY'
      ? t('readyTitle')
      : item.status === 'FAILED'
        ? t('failedTitle')
        : item.status === 'CANCELLED'
          ? t('cancelledTitle')
          : t('title');

  const details = [text.name(item.report), period(item.parameters)];
  if (item.status === 'READY' && item.rowCount !== undefined) {
    details.push(t('rows', { count: item.rowCount, rows: format.number(item.rowCount) }));
  }
  if (item.status === 'READY' && item.sizeBytes !== undefined) details.push(format.bytes(item.sizeBytes));

  const footer = running ? (
    <>
      <Button
        variant="outline"
        loading={cancel.isPending}
        onClick={() =>
          cancel.mutate(item.id, {
            onError: (error) => {
              // CONFLICT: it finished in the meantime; the next poll shows how.
              if (!(error instanceof ApiError && error.isConflict)) {
                notify.error(t('cancelFailed', { reason: failure(error) }));
              }
            },
          })
        }
      >
        {t('cancel')}
      </Button>
      <Button variant="primary" onClick={() => onOpenChange(false)}>
        {t('background')}
      </Button>
    </>
  ) : (
    <>
      <Button asChild variant="outline">
        <Link href={recordRoutes.exportHistory() as Route}>{t('openHistory')}</Link>
      </Button>
      {item.status === 'READY' ? (
        <DownloadButton item={item} variant="primary" size="default" />
      ) : (
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          {t('close')}
        </Button>
      )}
    </>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      subtitle={`${text.formatName(item.format)} · ${filters(item.parameters)}`}
      footer={footer}
    >
      <div className="flex flex-col gap-16">
        <div className="flex items-start gap-12 rounded-menu border border-admin-border-default p-12">
          <FileIcon
            aria-hidden
            strokeWidth={1.75}
            className="mt-2 size-16 shrink-0 text-admin-text-tertiary"
          />
          <div className="flex min-w-0 flex-col">
            <span className="fga-body-strong break-all text-text-primary">
              {item.fileName ?? text.name(item.report)}
            </span>
            <span className="fga-caption text-admin-text-tertiary tabular-nums">{details.join(' · ')}</span>
          </div>
        </div>
        {running ? <Progress item={item} /> : null}
        {item.status === 'FAILED' ? (
          <Banner tone="danger" title={t('failedTitle')}>
            {item.failureCode ? tCodes(item.failureCode) : t('failedToast')}
          </Banner>
        ) : null}
        {item.status === 'CANCELLED' ? (
          <p className="fga-body-default text-admin-text-secondary">{t('cancelledBody')}</p>
        ) : null}
        {running ? (
          <p className="flex items-start gap-8 fga-caption text-admin-text-tertiary">
            <Info aria-hidden strokeWidth={1.75} className="mt-2 size-16 shrink-0" />
            {t('keepWorking')}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

/** Rows written so far over the rows the file will have, when the backend knows both. */
function Progress({ item }: { item: ReportExport }) {
  const t = useTranslations('reports.exporting');
  const format = useFormat();
  const written = item.rowsWritten ?? 0;
  const expected = item.expectedRows;
  const known = expected !== undefined && expected > 0;
  const percent = known ? Math.min(100, Math.round((written / expected) * 100)) : undefined;
  const label = item.status === 'QUEUED' ? t('queued') : t('writing');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between gap-12">
        <span className="fga-body-strong text-text-primary">{label}</span>
        {percent !== undefined ? (
          <span className="fga-body-strong text-text-primary tabular-nums">{t('percent', { percent })}</span>
        ) : null}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={known ? expected : undefined}
        aria-valuenow={known ? written : undefined}
        className="h-6 w-full overflow-hidden rounded-full bg-surface-sunken"
      >
        <span
          className={
            known
              ? 'block h-full rounded-full bg-action-primary transition-[width] duration-200 motion-reduce:transition-none'
              : 'block h-full w-1/3 rounded-full bg-action-primary motion-safe:animate-pulse'
          }
          style={known ? { width: `${percent}%` } : undefined}
        />
      </div>
      <span className="fga-caption text-admin-text-tertiary tabular-nums">
        {known
          ? t('rowsOf', { written: format.number(written), expected: format.number(expected) })
          : t('rowsSoFar', { count: written, rows: format.number(written) })}
      </span>
    </div>
  );
}
