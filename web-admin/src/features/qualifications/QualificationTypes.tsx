'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, ArchiveRestore, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { EmptyState } from '@/components/feedback/States';
import { Badge, StatusBadge } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { MenuItem } from '@/components/overlay/Menu';
import { EmptyValue, NumberCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FailureBanner } from '@/features/notifications/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  type QualificationType,
  useDeleteQualificationType,
  useQualificationTypes,
  useSaveQualificationType,
} from './api';
import { serverFieldErrors, useFieldText } from './parts';
import { isWholeNumber, LIMITS, typeBody, typeValues, type TypeValues } from './qualificationView';

/** A stable empty list while the types load: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

type Open = { kind: 'edit'; type?: QualificationType } | { kind: 'delete'; type: QualificationType };

/** Qualifications › Types (`qualifications.manage`): what can be recorded, how long it is valid by default and how early it reminds. */
export function QualificationTypes() {
  const t = useTranslations('qualifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const allowed = can('qualifications.manage');
  const types = useQualificationTypes(true, allowed);
  const save = useSaveQualificationType();
  const [open, setOpen] = useState<Open>();

  const toggleActive = useCallback(
    (type: QualificationType) =>
      save.mutate(
        {
          kind: 'update',
          id: type.id,
          body: typeBody({ ...typeValues(type), active: !type.active }, type.version),
        },
        {
          onSuccess: (saved) =>
            notify.success(
              saved.active
                ? t('types.toast.activated', { name: saved.name })
                : t('types.toast.deactivated', { name: saved.name }),
            ),
          onError: () => notify.error(t('types.toast.changeFailed', { name: type.name })),
        },
      ),
    [save, t],
  );

  const columns = useMemo(() => {
    const helper = dataTableColumns<QualificationType>();
    return helper.columns([
      helper.display({
        id: 'name',
        header: t('types.columns.name'),
        // On phones the name wraps in full and the description keeps to two lines; wider, each is one truncated line.
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="fga-body-strong text-text-primary tablet:truncate">{row.original.name}</p>
            {row.original.description ? (
              <p className="fga-caption text-admin-text-tertiary max-tablet:line-clamp-2 tablet:truncate">
                {row.original.description}
              </p>
            ) : null}
          </div>
        ),
        meta: { className: 'tablet:max-w-0 tablet:w-[40%]' },
      }),
      helper.display({
        id: 'validity',
        header: t('types.columns.validity'),
        cell: ({ row }) =>
          row.original.defaultValidityMonths ? (
            <span className="whitespace-nowrap tabular-nums">
              {t('types.months', { count: row.original.defaultValidityMonths })}
            </span>
          ) : (
            <EmptyValue label={t('types.noValidity')} />
          ),
      }),
      helper.display({
        id: 'reminder',
        header: t('types.columns.reminder'),
        meta: { align: 'right', className: 'hidden tablet:table-cell' },
        cell: ({ row }) => <NumberCell>{t('types.days', { count: row.original.reminderDays })}</NumberCell>,
      }),
      helper.display({
        id: 'inUse',
        header: t('types.columns.inUse'),
        cell: ({ row }) =>
          row.original.inUse ? (
            <Badge tone="neutral">{t('types.inUse')}</Badge>
          ) : (
            <EmptyValue label={t('types.notInUse')} />
          ),
        meta: { className: 'hidden laptop:table-cell' },
      }),
      helper.display({
        id: 'status',
        header: t('types.columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.active ? 'ACTIVE' : 'INACTIVE'} />,
      }),
    ]);
  }, [t]);

  const rowActions = useCallback(
    (type: QualificationType) => (
      <>
        <MenuItem icon={<Pencil strokeWidth={1.75} />} onSelect={() => setOpen({ kind: 'edit', type })}>
          {t('actions.edit')}
        </MenuItem>
        <MenuItem
          icon={type.active ? <Archive strokeWidth={1.75} /> : <ArchiveRestore strokeWidth={1.75} />}
          onSelect={() => toggleActive(type)}
        >
          {type.active ? t('types.deactivate') : t('types.activate')}
        </MenuItem>
        {type.inUse ? null : (
          <MenuItem
            danger
            icon={<Trash2 strokeWidth={1.75} />}
            onSelect={() => setOpen({ kind: 'delete', type })}
          >
            {t('actions.delete')}
          </MenuItem>
        )}
      </>
    ),
    [t, toggleActive],
  );

  if (!allowed || (types.error instanceof ApiError && types.error.status === 403)) {
    return <PermissionDenied area={tNav('qualifications')}>{t('types.denied')}</PermissionDenied>;
  }

  return (
    <Card
      title={t('tabs.types')}
      description={t('types.description')}
      actions={
        <Button icon={<Plus strokeWidth={1.75} />} onClick={() => setOpen({ kind: 'edit' })}>
          {t('types.add')}
        </Button>
      }
      flush
    >
      <DataTable
        label={t('tabs.types')}
        stickyHeader={false}
        columns={columns}
        data={types.data ?? NO_ROWS}
        getRowId={(row) => row.id}
        status={types.status}
        error={types.error}
        onRetry={() => void types.refetch()}
        onRowClick={(type) => setOpen({ kind: 'edit', type })}
        rowActions={rowActions}
        loadingLabel={t('loading')}
        empty={
          <EmptyState
            icon={<Tags strokeWidth={1.75} />}
            title={t('types.emptyTitle')}
            actions={
              <Button variant="primary" onClick={() => setOpen({ kind: 'edit' })}>
                {t('types.add')}
              </Button>
            }
          >
            {t('types.emptyBody')}
          </EmptyState>
        }
      />
      {open?.kind === 'edit' ? (
        <TypeDialog type={open.type} onClose={() => setOpen(undefined)} onReload={() => types.refetch()} />
      ) : null}
      {open?.kind === 'delete' ? (
        <DeleteTypeDialog type={open.type} onClose={() => setOpen(undefined)} />
      ) : null}
    </Card>
  );
}

const TYPE_FIELDS = {
  name: 'name',
  description: 'description',
  defaultValidityMonths: 'defaultValidityMonths',
  reminderDays: 'reminderDays',
} as const;
type TypeField = (typeof TYPE_FIELDS)[keyof typeof TYPE_FIELDS];

function TypeDialog({
  type,
  onClose,
  onReload,
}: {
  type?: QualificationType;
  onClose: () => void;
  onReload: () => Promise<unknown>;
}) {
  const t = useTranslations('qualifications.types');
  const tActions = useTranslations('qualifications.actions');
  const fieldText = useFieldText();
  const save = useSaveQualificationType();
  const [failure, setFailure] = useState<unknown>();
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string(),
          description: z.string(),
          defaultValidityMonths: z.string(),
          reminderDays: z.string(),
          active: z.boolean(),
        })
        .superRefine((values, ctx) => {
          const name = values.name.trim();
          if (!name) ctx.addIssue({ code: 'custom', path: ['name'], message: t('form.nameRequired') });
          if (name.length > LIMITS.typeName) {
            ctx.addIssue({
              code: 'custom',
              path: ['name'],
              message: t('form.tooLong', { max: LIMITS.typeName }),
            });
          }
          if (values.description.trim().length > LIMITS.typeDescription) {
            ctx.addIssue({
              code: 'custom',
              path: ['description'],
              message: t('form.tooLong', { max: LIMITS.typeDescription }),
            });
          }
          const { min, max } = LIMITS.validityMonths;
          if (values.defaultValidityMonths.trim() && !isWholeNumber(values.defaultValidityMonths, min, max)) {
            ctx.addIssue({
              code: 'custom',
              path: ['defaultValidityMonths'],
              message: t('form.between', { min, max }),
            });
          }
          const reminder = LIMITS.reminderDays;
          if (!isWholeNumber(values.reminderDays, reminder.min, reminder.max)) {
            ctx.addIssue({
              code: 'custom',
              path: ['reminderDays'],
              message: t('form.between', { min: reminder.min, max: reminder.max }),
            });
          }
        }),
    [t],
  );
  const form = useForm<TypeValues>({ resolver: zodResolver(schema), defaultValues: typeValues(type) });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    setFailure(undefined);
    const body = typeBody(values, type?.version);
    save.mutate(type ? { kind: 'update', id: type.id, body } : { kind: 'create', body }, {
      onSuccess: (saved) => {
        notify.success(
          type ? t('toast.saved', { name: saved.name }) : t('toast.added', { name: saved.name }),
        );
        onClose();
      },
      onError: (error) => {
        if (error instanceof ApiError && error.isConflict) {
          // A stale version, or the name is taken by another type.
          if (type && error.fieldErrors.length === 0) setConflict(true);
          else form.setError('name', { type: 'server', message: t('form.nameTaken') });
          return;
        }
        const matched = Object.entries(serverFieldErrors<TypeField>(error, TYPE_FIELDS, fieldText)) as [
          TypeField,
          string,
        ][];
        for (const [field, message] of matched) form.setError(field, { type: 'server', message });
        if (matched.length === 0) setFailure(error);
      },
    });
  });

  return (
    <>
      <Dialog
        open
        onOpenChange={(next) => (next ? undefined : onClose())}
        busy={save.isPending}
        icon={<Tags strokeWidth={1.75} />}
        title={type ? t('editTitle') : t('addTitle')}
        footer={
          <>
            <Button onClick={onClose} disabled={save.isPending}>
              {tActions('cancel')}
            </Button>
            <Button variant="primary" loading={save.isPending} onClick={() => void submit()}>
              {type ? tActions('save') : t('add')}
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
          {failure ? <FailureBanner title={t('saveFailed')} error={failure} /> : null}
          <Field label={t('form.name')} required error={errors.name?.message}>
            <Input {...form.register('name')} maxLength={LIMITS.typeName} disabled={save.isPending} />
          </Field>
          <Field label={t('form.description')} optional error={errors.description?.message}>
            <Textarea
              {...form.register('description')}
              rows={2}
              maxLength={LIMITS.typeDescription}
              disabled={save.isPending}
            />
          </Field>
          <div className="grid gap-16 tablet:grid-cols-2">
            <Field
              label={t('form.validity')}
              optional
              error={errors.defaultValidityMonths?.message}
              hint={t('form.validityHint')}
            >
              <Input
                {...form.register('defaultValidityMonths')}
                inputMode="numeric"
                trailing={
                  <span className="fga-caption text-admin-text-tertiary">{t('form.monthsUnit')}</span>
                }
                disabled={save.isPending}
              />
            </Field>
            <Field
              label={t('form.reminder')}
              required
              error={errors.reminderDays?.message}
              hint={t('form.reminderHint')}
            >
              <Input
                {...form.register('reminderDays')}
                inputMode="numeric"
                trailing={<span className="fga-caption text-admin-text-tertiary">{t('form.daysUnit')}</span>}
                disabled={save.isPending}
              />
            </Field>
          </div>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                label={t('form.active')}
                disabled={save.isPending}
              />
            )}
          />
        </form>
      </Dialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        title={t('conflictTitle')}
        description={t('conflictBody')}
        reloading={reloading}
        onReload={() => {
          setReloading(true);
          void onReload().finally(() => {
            setReloading(false);
            setConflict(false);
            onClose();
          });
        }}
      />
    </>
  );
}

function DeleteTypeDialog({ type, onClose }: { type: QualificationType; onClose: () => void }) {
  const t = useTranslations('qualifications.types');
  const remove = useDeleteQualificationType();
  const [failure, setFailure] = useState<unknown>();
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={t('deleteTitle', { name: type.name })}
      confirmLabel={t('deleteConfirm')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(type.id, {
          onSuccess: () => {
            notify.success(t('toast.deleted', { name: type.name }));
            onClose();
          },
          onError: setFailure,
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('deleteBody')}</p>
        {failure instanceof ApiError && failure.isConflict ? (
          <FailureBanner title={t('deleteInUse')} error={failure} />
        ) : failure ? (
          <FailureBanner title={t('deleteFailed')} error={failure} />
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
