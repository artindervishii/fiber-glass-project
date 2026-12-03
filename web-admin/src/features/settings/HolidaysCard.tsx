'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarX, ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { DatePicker } from '@/components/date/DatePicker';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/overlay/Menu';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { type PublicHoliday, useDeleteHoliday, usePublicHolidays, useSaveHoliday } from './api';

/** A calendar date ("2026-12-25") as "Fri, 25 Dec 2026" in the reader's language. */
function useHolidayDate(): (iso: string) => string {
  const format = useFormatter();
  return (iso) =>
    format.dateTime(new Date(`${iso}T12:00:00Z`), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
}

/**
 * The public holidays of one calendar (region) and year. Holidays are not counted as leave or working days;
 * schedules.manage may add, rename, move and delete them.
 */
export function HolidaysCard({
  region,
  regionRow,
}: {
  /** The calendar to show; absent for the company's default calendar. */
  region?: string;
  /** The calendar choice, when the account may change it. */
  regionRow?: ReactNode;
}) {
  const t = useTranslations('settings.leave.holidays');
  const can = useCan();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const query = usePublicHolidays(region, year);
  const holidayDate = useHolidayDate();
  const [dialog, setDialog] = useState<{ holiday?: PublicHoliday } | null>(null);
  const [deleting, setDeleting] = useState<PublicHoliday>();
  const canManage = can('schedules.manage');
  const effectiveRegion = region ?? query.data?.[0]?.region;

  return (
    <Card
      flush
      title={
        <span className="flex items-baseline gap-8">
          {t('title')}
          {query.data ? (
            <span className="fga-body-default font-normal text-admin-text-tertiary">
              {t('count', { count: query.data.length, year })}
            </span>
          ) : null}
        </span>
      }
      actions={
        <>
          <div className="flex items-center gap-4">
            <IconButton
              label={t('previousYear')}
              icon={<ChevronLeft strokeWidth={1.75} />}
              onClick={() => setYear((y) => y - 1)}
            />
            <span
              className="min-w-40 text-center fga-body-strong text-text-primary tabular-nums"
              aria-live="polite"
            >
              {year}
            </span>
            <IconButton
              label={t('nextYear')}
              icon={<ChevronRight strokeWidth={1.75} />}
              onClick={() => setYear((y) => y + 1)}
            />
          </div>
          {canManage && effectiveRegion ? (
            <Button icon={<Plus strokeWidth={1.75} />} onClick={() => setDialog({})}>
              {t('add')}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col divide-y divide-admin-border-default">
        {regionRow}
        {query.isPending ? (
          Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-24 px-16 py-12">
              <Skeleton className="h-14 w-120" />
              <Skeleton className="h-14 w-1/3" />
            </div>
          ))
        ) : query.isError ? (
          <ErrorState
            error={query.error}
            title={t('loadFailed')}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : query.data.length === 0 ? (
          <EmptyState icon={<CalendarX strokeWidth={1.75} />} title={t('empty', { year })}>
            {canManage ? t('emptyBody') : null}
          </EmptyState>
        ) : (
          <ul aria-label={t('title')}>
            {query.data.map((holiday) => (
              <li
                key={holiday.id}
                className="flex min-h-table-row-compact items-center gap-16 border-t border-admin-border-default px-16 py-2 first:border-t-0"
              >
                <span className="w-120 shrink-0 fga-body-default text-admin-text-secondary tabular-nums">
                  {holidayDate(holiday.date)}
                </span>
                <span className="min-w-0 flex-1 truncate fga-body-default text-text-primary">
                  {holiday.name}
                </span>
                {canManage ? (
                  <Menu>
                    <MenuTrigger asChild>
                      <IconButton
                        label={t('actionsFor', { name: holiday.name })}
                        icon={<MoreHorizontal strokeWidth={1.75} />}
                        size="small"
                        noTooltip
                      />
                    </MenuTrigger>
                    <MenuContent align="end">
                      <MenuItem icon={<Pencil strokeWidth={1.75} />} onSelect={() => setDialog({ holiday })}>
                        {t('edit')}
                      </MenuItem>
                      <MenuItem
                        danger
                        icon={<Trash2 strokeWidth={1.75} />}
                        onSelect={() => setDeleting(holiday)}
                      >
                        {t('delete')}
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      {effectiveRegion ? (
        <HolidayDialog
          open={dialog !== null}
          onOpenChange={(open) => (open ? undefined : setDialog(null))}
          holiday={dialog?.holiday}
          region={effectiveRegion}
        />
      ) : null}
      <DeleteHoliday holiday={deleting} onClose={() => setDeleting(undefined)} />
    </Card>
  );
}

function DeleteHoliday({ holiday, onClose }: { holiday?: PublicHoliday; onClose: () => void }) {
  const t = useTranslations('settings.leave.holidays');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const holidayDate = useHolidayDate();
  const remove = useDeleteHoliday();
  return (
    <ConfirmDialog
      open={holiday !== undefined}
      onOpenChange={(open) => (open ? undefined : onClose())}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={t('deleteTitle', { name: holiday?.name ?? '' })}
      confirmLabel={tCommon('delete')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() => {
        if (!holiday) return;
        remove.mutate(holiday, {
          onSuccess: () => {
            notify.success(t('deleted'));
            onClose();
          },
          onError: (thrown) => notify.error(t('deleteFailed', { reason: errorMessage(thrown) })),
        });
      }}
    >
      {holiday ? t('deleteBody', { date: holidayDate(holiday.date) }) : null}
    </ConfirmDialog>
  );
}

const FORM_ID = 'public-holiday-form';

function HolidayDialog({
  open,
  onOpenChange,
  holiday,
  region,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  holiday?: PublicHoliday;
  region: string;
}) {
  const t = useTranslations('settings.leave.holidays.dialog');
  const tCommon = useTranslations('common.actions');
  const save = useSaveHoliday();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<CalendarX strokeWidth={1.75} />}
      title={holiday ? t('editTitle') : t('newTitle')}
      busy={save.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={save.isPending}>
            {holiday ? t('save') : t('create')}
          </Button>
        </>
      }
    >
      {open ? (
        <HolidayForm holiday={holiday} region={region} save={save} onDone={() => onOpenChange(false)} />
      ) : null}
    </Dialog>
  );
}

function HolidayForm({
  holiday,
  region,
  save,
  onDone,
}: {
  holiday?: PublicHoliday;
  region: string;
  save: ReturnType<typeof useSaveHoliday>;
  onDone: () => void;
}) {
  const t = useTranslations('settings.leave.holidays.dialog');
  const tValidation = useTranslations('settings.validation');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const schema = useMemo(
    () =>
      z.object({
        date: z.string().min(1, tValidation('required')),
        name: z
          .string()
          .trim()
          .min(1, tValidation('required'))
          .max(150, tValidation('tooLong', { max: 150 })),
      }),
    [tValidation],
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { date: holiday?.date ?? '', name: holiday?.name ?? '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { holiday, region, input },
      {
        onSuccess: () => {
          notify.success(holiday ? t('saved') : t('created'));
          onDone();
        },
        onError: (thrown) => {
          const error = ApiError.fromThrown(thrown);
          if (error.isConflict && !holiday) {
            form.setError('date', { type: 'server', message: t('duplicate') });
            return;
          }
          if (
            error.code === 'VALIDATION_FAILED' &&
            applyFieldErrors(error, form.setError, fieldMessage, ['date', 'name'])
          ) {
            return;
          }
          notify.error(t('failed', { reason: errorMessage(error) }));
        },
      },
    ),
  );

  return (
    <form id={FORM_ID} noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-16">
      <fieldset disabled={save.isPending} className="flex min-w-0 flex-col gap-16">
        <Field label={t('date')} error={errors.date?.message}>
          <Controller
            control={form.control}
            name="date"
            render={({ field }) => (
              <DatePicker
                value={field.value === '' ? undefined : field.value}
                onValueChange={field.onChange}
              />
            )}
          />
        </Field>
        <Field label={t('name')} error={errors.name?.message}>
          <Input {...form.register('name')} />
        </Field>
      </fieldset>
    </form>
  );
}
