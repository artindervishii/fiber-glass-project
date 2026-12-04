'use client';

import { Download, Lock, Upload } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { EmptyState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { FileDropzone, FileRow } from '@/components/form/FileDropzone';
import { Select } from '@/components/form/Select';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { EmptyValue, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PermissionDenied } from '@/features/shell';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useDayFormat } from '../../working-hours/format';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_CATEGORIES,
  DOCUMENT_MAX_BYTES,
  type DocumentCategory,
  documentContentUrl,
  type EmployeeDocument,
  useEmployeeDocuments,
  useUploadEmployeeDocument,
} from '../api';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'];

/**
 * Employee documents (04): metadata only. Files open through the dashboard server (never cached); entries the
 * account may not open are restricted, as the backend marks them. HR adds files with a category.
 */
export function DocumentsTab() {
  const t = useTranslations('employees.documents');
  const tTabs = useTranslations('employees.profile.tabs');
  const employee = useProfileEmployee();
  const can = useCan();
  const format = useFormatter();
  const params = useQueryParams();
  const page = params.getNumber('page', 0);
  const [uploading, setUploading] = useState(false);
  const allowed = can('employees.read', 'TEAM') || can('documents.medical.read', 'TEAM');
  const canUpload = can('employees.manage') && can('documents.medical.read', 'TEAM');
  const query = useEmployeeDocuments(employee.id, page);
  const day = useDayFormat();

  const columns = useMemo(() => {
    const helper = dataTableColumns<EmployeeDocument>();
    const size = (bytes: number) =>
      bytes >= 1024 * 1024
        ? t('megabytes', { size: format.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) })
        : t('kilobytes', { size: format.number(Math.max(1, Math.round(bytes / 1024))) });
    return helper.columns([
      helper.display({
        id: 'document',
        header: t('columns.document'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => {
          const document = row.original;
          if (document.restricted) {
            return (
              <span className="flex items-center gap-6 text-admin-text-tertiary">
                <Lock aria-hidden className="size-12 shrink-0" strokeWidth={2} />
                {t('restricted')}
              </span>
            );
          }
          const leave = document.leaveRequest;
          return (
            <TwoLineCell
              primary={<span className="break-all">{document.fileName}</span>}
              secondary={
                leave ? (
                  <Link
                    href={recordRoutes.leaveRequest(leave.id)}
                    className="text-text-accent hover:underline"
                  >
                    {t('attachedTo', {
                      range:
                        leave.startDate === leave.endDate
                          ? day.medium(leave.startDate)
                          : day.range(leave.startDate, leave.endDate),
                    })}
                  </Link>
                ) : undefined
              }
            />
          );
        },
      }),
      helper.display({
        id: 'category',
        header: t('columns.category'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{t(`categories.${row.original.category}`)}</span>
        ),
      }),
      helper.display({
        id: 'uploaded',
        header: t('columns.uploaded'),
        cell: ({ row }) => (
          <TwoLineCell
            primary={
              <span className="whitespace-nowrap">
                {format.dateTime(new Date(row.original.uploadedAt), { dateStyle: 'medium' })}
              </span>
            }
            secondary={row.original.uploadedBy}
          />
        ),
      }),
      helper.display({
        id: 'size',
        header: t('columns.size'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.sizeBytes !== undefined ? (
            <span className="whitespace-nowrap">{size(row.original.sizeBytes)}</span>
          ) : (
            <EmptyValue label={t('hidden')} />
          ),
      }),
      helper.display({
        id: 'open',
        header: () => <span className="sr-only">{t('columns.open')}</span>,
        meta: { align: 'right', className: 'w-48' },
        cell: ({ row }) =>
          row.original.restricted ? null : (
            <Button asChild size="small" variant="ghost">
              <a
                href={documentContentUrl(row.original.id)}
                download={row.original.fileName}
                aria-label={t('download', { name: row.original.fileName ?? '' })}
              >
                <Download strokeWidth={1.75} />
                {t('downloadShort')}
              </a>
            </Button>
          ),
      }),
    ]);
  }, [day, format, t]);

  if (!allowed) return <PermissionDenied area={tTabs('documents')} headingLevel="h2" />;

  return (
    <>
      <Card
        title={t('title')}
        description={t('description')}
        actions={
          canUpload ? (
            <Button size="small" icon={<Upload strokeWidth={1.75} />} onClick={() => setUploading(true)}>
              {t('upload')}
            </Button>
          ) : null
        }
        flush
      >
        <DataTable<EmployeeDocument>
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
          empty={<EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>}
        />
      </Card>
      {canUpload ? <UploadDialog open={uploading} onOpenChange={setUploading} /> : null}
    </>
  );
}

function UploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations('employees.documents');
  const tCommon = useTranslations('common.upload');
  const format = useFormatter();
  const employee = useProfileEmployee();
  const errorMessage = useErrorMessage();
  const upload = useUploadEmployeeDocument(employee.id);
  const [category, setCategory] = useState<DocumentCategory>();
  const [file, setFile] = useState<File>();
  const [fileProblem, setFileProblem] = useState<string>();
  const [categoryMissing, setCategoryMissing] = useState(false);

  function close(next: boolean) {
    if (!next) {
      setCategory(undefined);
      setFile(undefined);
      setFileProblem(undefined);
      setCategoryMissing(false);
      upload.reset();
    }
    onOpenChange(next);
  }

  function choose(files: File[]) {
    const chosen = files[0];
    if (!chosen) return;
    upload.reset();
    // The backend checks again; this only saves sending a file it would refuse.
    const typeOk = ALLOWED_TYPES.includes(chosen.type) || /\.heic$/i.test(chosen.name);
    setFileProblem(
      !typeOk ? t('typeNotAllowed') : chosen.size > DOCUMENT_MAX_BYTES ? t('tooLarge') : undefined,
    );
    setFile(chosen);
  }

  const failure = fileProblem ?? (upload.isError ? errorMessage(upload.error) : undefined);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={close}
      icon={<Upload strokeWidth={1.75} />}
      title={t('uploadTitle', { name: employee.displayName })}
      confirmLabel={t('uploadConfirm')}
      pending={upload.isPending}
      onConfirm={() => {
        if (!category) {
          setCategoryMissing(true);
          return;
        }
        if (!file || fileProblem) return;
        upload.mutate(
          { file, category },
          {
            onSuccess: () => {
              notify.success(t('uploaded', { name: file.name }));
              close(false);
            },
          },
        );
      }}
    >
      <div className="flex flex-col gap-16">
        <Field label={t('category')} required error={categoryMissing ? t('chooseCategory') : undefined}>
          <Select
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setCategoryMissing(false);
            }}
            placeholder={t('chooseCategory')}
            options={DOCUMENT_CATEGORIES.map((value) => ({ value, label: t(`categories.${value}`) }))}
          />
        </Field>
        {file ? (
          failure ? (
            <FileRow
              name={file.name}
              state={{ kind: 'error', message: failure }}
              onRemove={() => setFile(undefined)}
            />
          ) : (
            <div className="flex items-center gap-8 rounded-control border border-admin-border-default px-12 py-8">
              <p className="min-w-0 flex-1 truncate fga-body-strong text-text-primary">{file.name}</p>
              <span className="fga-caption text-admin-text-tertiary tabular-nums">
                {t('kilobytes', { size: format.number(Math.max(1, Math.round(file.size / 1024))) })}
              </span>
              <Button
                size="small"
                variant="ghost"
                disabled={upload.isPending}
                onClick={() => setFile(undefined)}
                aria-label={tCommon('remove', { name: file.name })}
              >
                {t('replace')}
              </Button>
            </div>
          )
        ) : (
          <FileDropzone onFiles={choose} accept={DOCUMENT_ACCEPT} hint={t('hint')} />
        )}
        <p className="fga-caption text-admin-text-tertiary">{t('privacy')}</p>
      </div>
    </ConfirmDialog>
  );
}
