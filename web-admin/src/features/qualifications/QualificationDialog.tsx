'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Award, Download, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { DatePicker } from '@/components/date/DatePicker';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { FileDropzone, FileRow } from '@/components/form/FileDropzone';
import { Input } from '@/components/form/Input';
import { Select } from '@/components/form/Select';
import { Textarea } from '@/components/form/Textarea';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  documentContentUrl,
  useUploadEmployeeDocument,
} from '@/features/employees/api';
import { FailureBanner } from '@/features/notifications/parts';
import { useFormat } from '@/features/reports/format';
import { DetailList, DetailRow } from '@/features/reports/parts';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  type Qualification,
  typeChoices,
  useDeleteQualification,
  useQualificationTypes,
  useSaveQualification,
} from './api';
import {
  EmployeeField,
  ExpiryCell,
  type PickedPerson,
  serverFieldErrors,
  StatusCell,
  useFieldText,
} from './parts';
import {
  LIMITS,
  qualificationBody,
  qualificationValues,
  type QualificationValues,
  suggestedExpiry,
} from './qualificationView';

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'];

const SERVER_FIELDS = {
  typeId: 'typeId',
  issuedOn: 'issuedOn',
  expiresOn: 'expiresOn',
  certificateNumber: 'certificateNumber',
  issuer: 'issuer',
  notes: 'notes',
  documentId: 'documentId',
} as const;
type ServerField = (typeof SERVER_FIELDS)[keyof typeof SERVER_FIELDS];

export interface QualificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The record to change or show; without it the dialog adds one. */
  record?: Qualification;
  /** A new record's employee and type, when they are already known (profile tab, empty matrix cell). */
  preset?: { employee?: PickedPerson; typeId?: string };
  /** Asked after a refused save because someone else changed the record: loads it again. */
  onReload?: () => Promise<unknown>;
}

/**
 * Add or change a qualification (with `qualifications.manage`), or show one read-only. The certificate is
 * uploaded first, as an employee document of category QUALIFICATION, and the record then points at it.
 */
export function QualificationDialog(props: QualificationDialogProps) {
  const can = useCan();
  if (!props.open) return null;
  return can('qualifications.manage') ? <EditDialog {...props} /> : <ViewDialog {...props} />;
}

function ViewDialog({ open, onOpenChange, record }: QualificationDialogProps) {
  const t = useTranslations('qualifications');
  const format = useFormat();
  const can = useCan();
  if (!record) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<Award strokeWidth={1.75} />}
      title={record.type.name}
      subtitle={`${record.employee.displayName} · ${record.employee.employeeNumber}`}
      footer={<Button onClick={() => onOpenChange(false)}>{t('dialog.close')}</Button>}
    >
      <DetailList>
        <DetailRow label={t('fields.status')}>
          <StatusCell record={record} />
        </DetailRow>
        <DetailRow label={t('fields.issuedOn')}>
          <span className="tabular-nums">{format.date(record.issuedOn)}</span>
        </DetailRow>
        <DetailRow label={t('fields.expiresOn')}>
          <ExpiryCell record={record} />
        </DetailRow>
        {record.certificateNumber ? (
          <DetailRow label={t('fields.certificateNumber')}>{record.certificateNumber}</DetailRow>
        ) : null}
        {record.issuer ? <DetailRow label={t('fields.issuer')}>{record.issuer}</DetailRow> : null}
        {record.notes ? (
          <DetailRow label={t('fields.notes')}>
            <span className="break-words whitespace-pre-line">{record.notes}</span>
          </DetailRow>
        ) : null}
        {record.documentId ? (
          <DetailRow label={t('fields.certificate')}>
            {can('documents.medical.read', 'TEAM') ? (
              <CertificateLink documentId={record.documentId} />
            ) : (
              t('dialog.certificateAttached')
            )}
          </DetailRow>
        ) : null}
      </DetailList>
    </Dialog>
  );
}

function CertificateLink({ documentId }: { documentId: string }) {
  const t = useTranslations('qualifications.dialog');
  return (
    <Button asChild size="small" variant="ghost" className="-ml-8">
      <a href={documentContentUrl(documentId)} target="_blank" rel="noopener noreferrer">
        <Download strokeWidth={1.75} />
        {t('openCertificate')}
      </a>
    </Button>
  );
}

function useSchema() {
  const t = useTranslations('qualifications.form');
  return useMemo(
    () =>
      z
        .object({
          employee: z.object({ id: z.string(), name: z.string() }).optional(),
          typeId: z.string(),
          issuedOn: z.string().optional(),
          expiresOn: z.string().optional(),
          certificateNumber: z.string(),
          issuer: z.string(),
          notes: z.string(),
        })
        .superRefine((values, ctx) => {
          const issue = (path: keyof QualificationValues, message: string) =>
            ctx.addIssue({ code: 'custom', path: [path], message });
          if (!values.employee) issue('employee', t('employeeRequired'));
          if (!values.typeId) issue('typeId', t('typeRequired'));
          if (!values.issuedOn) issue('issuedOn', t('issuedRequired'));
          if (values.issuedOn && values.expiresOn && values.expiresOn < values.issuedOn) {
            issue('expiresOn', t('expiryBeforeIssue'));
          }
          if (values.certificateNumber.trim().length > LIMITS.certificateNumber) {
            issue('certificateNumber', t('tooLong', { max: LIMITS.certificateNumber }));
          }
          if (values.issuer.trim().length > LIMITS.issuer) {
            issue('issuer', t('tooLong', { max: LIMITS.issuer }));
          }
          if (values.notes.trim().length > LIMITS.notes) issue('notes', t('tooLong', { max: LIMITS.notes }));
        }),
    [t],
  );
}

function EditDialog({ open, onOpenChange, record, preset, onReload }: QualificationDialogProps) {
  const t = useTranslations('qualifications');
  const can = useCan();
  const fieldText = useFieldText();
  const schema = useSchema();
  const types = useQualificationTypes(true);
  const save = useSaveQualification();
  const form = useForm<QualificationValues>({
    resolver: zodResolver(schema),
    defaultValues: record
      ? qualificationValues(record)
      : { ...qualificationValues(), employee: preset?.employee, typeId: preset?.typeId ?? '' },
  });
  const { errors } = form.formState;
  const [employee, typeId, issuedOn, expiresOn] = useWatch({
    control: form.control,
    name: ['employee', 'typeId', 'issuedOn', 'expiresOn'],
  });
  const upload = useUploadEmployeeDocument(employee?.id ?? '');
  // A stored expiry is never replaced; on a new record the suggestion follows type and issue date until the
  // expiry is chosen by hand.
  const expiryChosen = useRef(Boolean(record));
  const [file, setFile] = useState<File>();
  const [fileProblem, setFileProblem] = useState<string>();
  const [uploaded, setUploaded] = useState<{ fileName: string; documentId: string }>();
  const [keepStored, setKeepStored] = useState(Boolean(record?.documentId));
  const [failure, setFailure] = useState<unknown>();
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const canUpload = can('employees.manage') && can('documents.medical.read', 'TEAM');
  const busy = save.isPending || upload.isPending;

  const choices = typeChoices(types.data ?? [], record?.type);
  const chosenType = choices.find((type) => type.id === typeId);

  function suggest(next: { typeId?: string; issuedOn?: string }) {
    if (expiryChosen.current) return;
    const type = choices.find((choice) => choice.id === (next.typeId ?? typeId));
    const suggestion = suggestedExpiry(next.issuedOn ?? issuedOn, type?.defaultValidityMonths);
    form.setValue('expiresOn', suggestion);
  }

  function chooseFile(files: File[]) {
    const chosen = files[0];
    if (!chosen) return;
    upload.reset();
    setUploaded(undefined);
    const typeOk = ALLOWED_TYPES.includes(chosen.type) || /\.heic$/i.test(chosen.name);
    setFileProblem(
      !typeOk
        ? t('dialog.typeNotAllowed')
        : chosen.size > DOCUMENT_MAX_BYTES
          ? t('dialog.tooLarge')
          : undefined,
    );
    setFile(chosen);
  }

  async function documentIdFor(values: QualificationValues): Promise<string | undefined> {
    if (file && !fileProblem) {
      if (uploaded && uploaded.fileName === file.name) return uploaded.documentId;
      const document = await upload.mutateAsync({ file, category: 'QUALIFICATION' });
      setUploaded({ fileName: file.name, documentId: document.id });
      return document.id;
    }
    return keepStored && values.employee?.id === record?.employee.id ? record?.documentId : undefined;
  }

  const submit = form.handleSubmit(async (values) => {
    setFailure(undefined);
    if (fileProblem) return;
    try {
      const documentId = await documentIdFor(values);
      const body = qualificationBody(values, documentId, record?.version);
      await save.mutateAsync(
        record
          ? { kind: 'update', id: record.id, body }
          : { kind: 'create', employeeId: values.employee?.id ?? '', body },
      );
      notify.success(record ? t('toast.saved') : t('toast.added', { name: values.employee?.name ?? '' }));
      onOpenChange(false);
    } catch (error) {
      if (record && error instanceof ApiError && error.isConflict) {
        setConflict(true);
        return;
      }
      const matched = serverFieldErrors<ServerField>(error, SERVER_FIELDS, fieldText);
      const fields = Object.entries(matched) as [ServerField, string][];
      for (const [field, message] of fields) {
        if (field === 'documentId') setFileProblem(message);
        else form.setError(field, { type: 'server', message });
      }
      if (fields.length === 0) setFailure(error);
    }
  });

  const validity = chosenType?.defaultValidityMonths;
  // "Filled in" only while the date is the type's suggestion; a stored or hand-picked date just names the validity.
  const suggested = Boolean(expiresOn) && expiresOn === suggestedExpiry(issuedOn, validity);
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        busy={busy}
        size="wide"
        icon={<Award strokeWidth={1.75} />}
        title={record ? t('dialog.editTitle') : t('dialog.addTitle')}
        subtitle={record ? `${record.employee.displayName} · ${record.type.name}` : undefined}
        footer={
          <>
            {record ? (
              <Button
                variant="destructive"
                className="mr-auto"
                onClick={() => setRemoving(true)}
                disabled={busy}
                icon={<Trash2 strokeWidth={1.75} />}
              >
                {t('actions.delete')}
              </Button>
            ) : null}
            <Button onClick={() => onOpenChange(false)} disabled={busy}>
              {t('actions.cancel')}
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void submit()}>
              {record ? t('actions.save') : t('actions.add')}
            </Button>
          </>
        }
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="flex flex-col gap-16"
        >
          {failure ? <FailureBanner title={t('dialog.failed')} error={failure} /> : null}
          <div className="grid gap-16 tablet:grid-cols-2">
            <Field label={t('fields.employee')} required error={errors.employee?.message}>
              <Controller
                control={form.control}
                name="employee"
                render={({ field }) => (
                  <EmployeeField
                    value={field.value}
                    onChange={(person) => {
                      field.onChange(person);
                      form.clearErrors('employee');
                    }}
                    placeholder={t('form.chooseEmployee')}
                    disabled={busy || Boolean(record) || Boolean(preset?.employee)}
                  />
                )}
              />
            </Field>
            <Field label={t('fields.type')} required error={errors.typeId?.message}>
              <Controller
                control={form.control}
                name="typeId"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={(next) => {
                      field.onChange(next);
                      form.clearErrors('typeId');
                      suggest({ typeId: next });
                    }}
                    placeholder={types.isPending ? t('form.loadingTypes') : t('form.chooseType')}
                    disabled={busy || types.isPending}
                    options={choices.map((type) => ({
                      value: type.id,
                      label: type.active ? type.name : t('form.inactiveType', { name: type.name }),
                    }))}
                  />
                )}
              />
            </Field>
            <Field label={t('fields.issuedOn')} required error={errors.issuedOn?.message}>
              <Controller
                control={form.control}
                name="issuedOn"
                render={({ field }) => (
                  <DatePicker
                    value={field.value}
                    onValueChange={(next) => {
                      field.onChange(next);
                      form.clearErrors('issuedOn');
                      suggest({ issuedOn: next });
                    }}
                    disabled={busy}
                  />
                )}
              />
            </Field>
            <Field
              label={t('fields.expiresOn')}
              optional
              error={errors.expiresOn?.message}
              hint={
                validity
                  ? t(suggested ? 'form.expirySuggested' : 'form.typeValidity', { count: validity })
                  : chosenType
                    ? t('form.noDefaultValidity')
                    : t('form.expiryHint')
              }
            >
              <Controller
                control={form.control}
                name="expiresOn"
                render={({ field }) => (
                  <div className="flex items-center gap-8">
                    <DatePicker
                      value={field.value}
                      onValueChange={(next) => {
                        expiryChosen.current = true;
                        field.onChange(next);
                        form.clearErrors('expiresOn');
                      }}
                      disabled={busy}
                      className="min-w-0 flex-1"
                    />
                    {field.value ? (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          expiryChosen.current = true;
                          field.onChange(undefined);
                        }}
                      >
                        {t('form.noExpiry')}
                      </Button>
                    ) : null}
                  </div>
                )}
              />
            </Field>
            <Field label={t('fields.certificateNumber')} optional error={errors.certificateNumber?.message}>
              <Input
                {...form.register('certificateNumber')}
                maxLength={LIMITS.certificateNumber}
                disabled={busy}
              />
            </Field>
            <Field label={t('fields.issuer')} optional error={errors.issuer?.message}>
              <Input {...form.register('issuer')} maxLength={LIMITS.issuer} disabled={busy} />
            </Field>
          </div>
          <Field label={t('fields.notes')} optional error={errors.notes?.message}>
            <Textarea {...form.register('notes')} rows={3} maxLength={LIMITS.notes} disabled={busy} />
          </Field>
          <Field label={t('fields.certificate')} optional hint={canUpload ? undefined : t('dialog.noUpload')}>
            <div className="flex flex-col gap-8">
              {keepStored && record?.documentId && !file ? (
                <div className="flex items-center gap-8 rounded-control border border-admin-border-default px-12 py-8">
                  <p className="min-w-0 flex-1 truncate fga-body-strong text-text-primary">
                    {t('dialog.certificateAttached')}
                  </p>
                  {can('documents.medical.read', 'TEAM') ? (
                    <CertificateLink documentId={record.documentId} />
                  ) : null}
                  {canUpload ? (
                    <Button size="small" variant="ghost" disabled={busy} onClick={() => setKeepStored(false)}>
                      {t('dialog.removeCertificate')}
                    </Button>
                  ) : null}
                </div>
              ) : file ? (
                <FileRow
                  name={file.name}
                  state={
                    fileProblem
                      ? { kind: 'error', message: fileProblem }
                      : { kind: 'uploaded', sizeBytes: file.size }
                  }
                  onRemove={
                    busy
                      ? undefined
                      : () => {
                          setFile(undefined);
                          setFileProblem(undefined);
                          setUploaded(undefined);
                        }
                  }
                />
              ) : canUpload ? (
                <FileDropzone
                  onFiles={chooseFile}
                  accept={DOCUMENT_ACCEPT}
                  hint={t('dialog.fileHint')}
                  disabled={busy || !employee}
                />
              ) : null}
              {canUpload && !employee && !file ? (
                <p className="fga-caption text-admin-text-tertiary">{t('dialog.employeeFirst')}</p>
              ) : null}
            </div>
          </Field>
        </form>
      </Dialog>
      {record && removing ? (
        <DeleteQualificationDialog
          record={record}
          onClose={() => setRemoving(false)}
          onDeleted={() => onOpenChange(false)}
        />
      ) : null}
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        title={t('conflict.title')}
        description={t('conflict.body')}
        reloading={reloading}
        onReload={() => {
          setReloading(true);
          void (onReload?.() ?? Promise.resolve()).finally(() => {
            setReloading(false);
            setConflict(false);
            onOpenChange(false);
          });
        }}
      />
    </>
  );
}

export function DeleteQualificationDialog({
  record,
  onClose,
  onDeleted,
}: {
  record: Qualification;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const t = useTranslations('qualifications');
  const remove = useDeleteQualification();
  const [failure, setFailure] = useState<unknown>();
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={t('delete.title')}
      confirmLabel={t('delete.confirm')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(record.id, {
          onSuccess: () => {
            notify.success(t('toast.deleted'));
            onClose();
            onDeleted?.();
          },
          onError: setFailure,
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('delete.body', { type: record.type.name, name: record.employee.displayName })}</p>
        {failure ? <FailureBanner title={t('delete.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}
