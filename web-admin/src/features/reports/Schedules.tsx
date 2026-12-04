'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { EmptyState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Select } from '@/components/form/Select';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { MenuItem } from '@/components/overlay/Menu';
import { EmptyValue, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FailureBanner } from '@/features/notifications/parts';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useFieldErrorMessage } from '@/lib/api/messages';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import {
  type ReportDefinition,
  type ReportSchedule,
  type ScheduleFrequency,
  type ScheduleRequest,
  type SchedulePeriod,
  useDefinitions,
  useDeleteSchedule,
  useSaveSchedule,
  useSchedules,
  type Weekday,
} from './api';
import { ReportsDenied, ReportsShell } from './Catalog';
import { useFailureText } from './Exporting';
import { useFormat } from './format';
import { useFiltersText, useReportText } from './reportText';
import { isClockTime } from '@/features/notifications/announcementView';
import { type ReportSettings, scheduleParameters, schedulePeriods } from './reportView';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

const FREQUENCIES: readonly ScheduleFrequency[] = ['DAILY', 'WEEKLY', 'MONTHLY'];
const WEEKDAYS: readonly Weekday[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];
const MONTH_DAYS = Array.from({ length: 28 }, (_, index) => String(index + 1));
const NO_PERIOD = 'NONE';

/** What a schedule's runs export: its filters, columns and format, and when it is a new one, from a report's settings. */
type ScheduleBase = Pick<ReportSettings, 'parameters' | 'columns' | 'format' | 'includeTotals'>;

interface ScheduleValues {
  name: string;
  frequency: ScheduleFrequency;
  dayOfWeek: Weekday;
  dayOfMonth: string;
  timeOfDay: string;
  period: string;
  active: boolean;
}

/** "Every Monday at 06:00", "Monthly on day 1 at 06:00", "Every day at 06:00". */
function useWhenText() {
  const t = useTranslations('reports.schedules');
  // Stable, so the list's columns (and the switches in them) are not rebuilt on every render.
  return useCallback(
    (schedule: Pick<ReportSchedule, 'frequency' | 'dayOfWeek' | 'dayOfMonth' | 'timeOfDay'>) => {
      const time = schedule.timeOfDay.slice(0, 5);
      if (schedule.frequency === 'WEEKLY' && schedule.dayOfWeek) {
        return t('when.WEEKLY', { day: t(`weekdays.${schedule.dayOfWeek}`), time });
      }
      if (schedule.frequency === 'MONTHLY' && schedule.dayOfMonth !== undefined) {
        return t('when.MONTHLY', { day: schedule.dayOfMonth, time });
      }
      return t('when.DAILY', { time });
    },
    [t],
  );
}

/** `/reports/schedules`: my scheduled exports, to pause, change or delete. */
export function ScheduleList() {
  const t = useTranslations('reports.schedules');
  const format = useFormat();
  const text = useReportText();
  const whenText = useWhenText();
  const definitions = useDefinitions();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const list = useSchedules(page, size);
  const [editing, setEditing] = useState<ReportSchedule>();
  const [deleting, setDeleting] = useState<ReportSchedule>();

  const columns = useMemo(() => {
    const helper = dataTableColumns<ReportSchedule>();
    return helper.columns([
      helper.accessor('name', {
        header: t('columns.name'),
        enableSorting: false,
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="fga-body-strong">{row.original.name}</span>}
            secondary={`${text.name(row.original.report)} · ${text.formatName(row.original.format)}`}
          />
        ),
        meta: { className: 'max-w-0 w-[32%]' },
      }),
      helper.display({
        id: 'when',
        header: t('columns.when'),
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="tabular-nums">{whenText(row.original)}</span>}
            secondary={row.original.period ? t(`periods.${row.original.period}`) : t('periods.NONE')}
          />
        ),
      }),
      helper.display({
        id: 'next',
        header: t('columns.next'),
        cell: ({ row }) =>
          row.original.active && row.original.nextRunAt ? (
            <span className="whitespace-nowrap tabular-nums">{format.moment(row.original.nextRunAt)}</span>
          ) : (
            <span className="text-admin-text-tertiary">{t('paused')}</span>
          ),
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.display({
        id: 'last',
        header: t('columns.last'),
        cell: ({ row }) =>
          row.original.lastRunAt ? (
            <span className="whitespace-nowrap tabular-nums">{format.moment(row.original.lastRunAt)}</span>
          ) : (
            <EmptyValue label={t('notRunYet')} />
          ),
        meta: { className: 'hidden desktop:table-cell' },
      }),
      helper.display({
        id: 'active',
        header: t('columns.active'),
        cell: ({ row }) => <ActiveSwitch schedule={row.original} />,
      }),
    ]);
  }, [format, t, text, whenText]);

  const definitionOf = useCallback(
    (schedule: ReportSchedule) => definitions.data?.find((item) => item.key === schedule.report),
    [definitions.data],
  );
  // Stable: DataTable rebuilds its columns, and so every cell, when the row menu changes.
  const rowActions = useCallback(
    (row: ReportSchedule) => (
      <>
        <MenuItem
          icon={<Pencil strokeWidth={1.75} />}
          disabled={!definitionOf(row)}
          onSelect={() => setEditing(row)}
        >
          {t('edit')}
        </MenuItem>
        <MenuItem danger icon={<Trash2 strokeWidth={1.75} />} onSelect={() => setDeleting(row)}>
          {t('delete')}
        </MenuItem>
      </>
    ),
    [definitionOf, t],
  );

  if (list.error instanceof ApiError && list.error.status === 403) return <ReportsDenied />;

  return (
    <ReportsShell tab="schedules">
      <Card flush>
        <DataTable
          label={t('label')}
          // No toolbar above the header: a sticky header would sit over the first row inside the card.
          stickyHeader={false}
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
            <EmptyState
              icon={<CalendarClock strokeWidth={1.75} />}
              title={t('emptyTitle')}
              actions={
                <Button asChild variant="primary">
                  <Link href={'/reports' as Route}>{t('openReports')}</Link>
                </Button>
              }
            >
              {t('emptyBody')}
            </EmptyState>
          }
        />
      </Card>
      {editing && definitionOf(editing) ? (
        <ScheduleDialog
          definition={definitionOf(editing) as ReportDefinition}
          base={editing}
          schedule={editing}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
      {deleting ? <DeleteScheduleDialog schedule={deleting} onClose={() => setDeleting(undefined)} /> : null}
    </ReportsShell>
  );
}

/** The request that saves a schedule as it is, with some of it changed (pause, resume). */
function requestOf(schedule: ReportSchedule, change: Partial<ScheduleRequest>): ScheduleRequest {
  return {
    name: schedule.name,
    report: schedule.report,
    parameters: schedule.parameters,
    ...(schedule.columns ? { columns: schedule.columns } : {}),
    format: schedule.format,
    includeTotals: schedule.includeTotals,
    frequency: schedule.frequency,
    ...(schedule.dayOfWeek ? { dayOfWeek: schedule.dayOfWeek } : {}),
    ...(schedule.dayOfMonth !== undefined ? { dayOfMonth: schedule.dayOfMonth } : {}),
    timeOfDay: schedule.timeOfDay.slice(0, 5),
    ...(schedule.period ? { period: schedule.period } : {}),
    active: schedule.active,
    version: schedule.version,
    ...change,
  };
}

function ActiveSwitch({ schedule }: { schedule: ReportSchedule }) {
  const t = useTranslations('reports.schedules');
  const failure = useFailureText();
  const save = useSaveSchedule();
  const [conflict, setConflict] = useState(false);
  return (
    <>
      <Switch
        checked={schedule.active}
        disabled={save.isPending}
        aria-label={t('activeNamed', { name: schedule.name })}
        onCheckedChange={(active) =>
          save.mutate(
            { kind: 'update', id: schedule.id, body: requestOf(schedule, { active }) },
            {
              onSuccess: (saved) =>
                notify.success(
                  saved.active
                    ? t('toastResumed', { name: saved.name })
                    : t('toastPaused', { name: saved.name }),
                ),
              onError: (error) => {
                if (error instanceof ApiError && error.isConflict) setConflict(true);
                else notify.error(t('saveFailed', { reason: failure(error) }));
              },
            },
          )
        }
      />
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        onReload={() => setConflict(false)}
        title={t('conflictTitle')}
        description={t('conflictBody')}
      />
    </>
  );
}

/** Create a schedule from a report's settings, or change one from the list. */
export function ScheduleDialog({
  definition,
  base,
  schedule,
  onClose,
}: {
  definition: ReportDefinition;
  base: ScheduleBase;
  schedule?: ReportSchedule;
  onClose: () => void;
}) {
  const t = useTranslations('reports.schedules');
  const text = useReportText();
  const filters = useFiltersText();
  const fieldMessage = useFieldErrorMessage();
  const save = useSaveSchedule();
  const [conflict, setConflict] = useState(false);
  const { periods, required } = schedulePeriods(definition);

  const schema = useMemo(() => {
    const periodRequired = schedulePeriods(definition).required;
    return z
      .object({
        name: z.string().trim().min(1, t('errors.nameRequired')).max(100, t('errors.nameTooLong')),
        frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
        dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
        dayOfMonth: z.string(),
        timeOfDay: z.string().refine(isClockTime, t('errors.time')),
        period: z.string(),
        active: z.boolean(),
      })
      .superRefine((values, ctx) => {
        if (periodRequired && values.period === NO_PERIOD) {
          ctx.addIssue({ code: 'custom', path: ['period'], message: t('errors.periodRequired') });
        }
      });
  }, [definition, t]);

  const form = useForm<ScheduleValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: schedule?.name ?? text.name(definition.key),
      frequency: schedule?.frequency ?? (periods.includes('PREVIOUS_MONTH') ? 'MONTHLY' : 'WEEKLY'),
      dayOfWeek: schedule?.dayOfWeek ?? 'MONDAY',
      dayOfMonth: String(schedule?.dayOfMonth ?? 1),
      timeOfDay: schedule?.timeOfDay.slice(0, 5) ?? '06:00',
      period:
        schedule?.period ??
        (required
          ? periods.includes('PREVIOUS_MONTH')
            ? 'PREVIOUS_MONTH'
            : (periods[0] ?? NO_PERIOD)
          : NO_PERIOD),
      active: schedule?.active ?? true,
    },
  });
  const frequency = useWatch({ control: form.control, name: 'frequency' });
  const errors = form.formState.errors;

  const submit = form.handleSubmit((values) => {
    const body: ScheduleRequest = {
      name: values.name.trim(),
      report: definition.key,
      parameters: scheduleParameters(base.parameters),
      ...(base.columns ? { columns: base.columns } : {}),
      format: base.format,
      includeTotals: base.includeTotals,
      frequency: values.frequency,
      ...(values.frequency === 'WEEKLY' ? { dayOfWeek: values.dayOfWeek } : {}),
      ...(values.frequency === 'MONTHLY' ? { dayOfMonth: Number(values.dayOfMonth) } : {}),
      timeOfDay: values.timeOfDay,
      ...(values.period !== NO_PERIOD ? { period: values.period as SchedulePeriod } : {}),
      active: values.active,
      ...(schedule ? { version: schedule.version } : {}),
    };
    save.mutate(schedule ? { kind: 'update', id: schedule.id, body } : { kind: 'create', body }, {
      onSuccess: (saved) => {
        notify.success(schedule ? t('updated', { name: saved.name }) : t('created', { name: saved.name }));
        onClose();
      },
      onError: (error) => {
        if (error instanceof ApiError && error.isConflict) {
          setConflict(true);
          return;
        }
        if (
          error instanceof ApiError &&
          error.fieldErrors.some((item) => item.field === 'name' && item.code === 'NOT_ALLOWED')
        ) {
          form.setError('name', { type: 'server', message: t('errors.nameTaken') });
          return;
        }
        applyFieldErrors(error, form.setError, fieldMessage, [
          'name',
          'dayOfWeek',
          'dayOfMonth',
          'timeOfDay',
          'period',
        ]);
      },
    });
  });

  const unmatched =
    save.error &&
    !(save.error instanceof ApiError && save.error.isConflict) &&
    !(
      save.error instanceof ApiError &&
      save.error.fieldErrors.some((item) =>
        ['name', 'dayOfWeek', 'dayOfMonth', 'timeOfDay', 'period'].includes(item.field),
      )
    );

  return (
    <>
      <Dialog
        open={!conflict}
        onOpenChange={(open) => (open ? undefined : onClose())}
        title={schedule ? t('editTitle') : t('newTitle')}
        subtitle={`${text.name(definition.key)} · ${text.formatName(base.format)} · ${filters(scheduleParameters(base.parameters))}`}
        busy={save.isPending}
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={save.isPending}>
              {t('cancel')}
            </Button>
            <Button variant="primary" loading={save.isPending} onClick={() => void submit()}>
              {schedule ? t('save') : t('create')}
            </Button>
          </>
        }
      >
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-16">
          <Field label={t('fields.name')} required error={errors.name?.message}>
            <Input {...form.register('name')} maxLength={100} autoComplete="off" />
          </Field>
          <Field label={t('fields.frequency')}>
            <Controller
              control={form.control}
              name="frequency"
              render={({ field }) => (
                <SegmentedControl
                  aria-label={t('fields.frequency')}
                  value={field.value}
                  onValueChange={field.onChange}
                  className="self-start"
                  options={FREQUENCIES.map((value) => ({ value, label: t(`frequencies.${value}`) }))}
                />
              )}
            />
          </Field>
          <div className="grid gap-16 tablet:grid-cols-2">
            {frequency === 'WEEKLY' ? (
              <Field label={t('fields.dayOfWeek')} required error={errors.dayOfWeek?.message}>
                <Controller
                  control={form.control}
                  name="dayOfWeek"
                  render={({ field }) => (
                    <Select<Weekday>
                      value={field.value}
                      onValueChange={field.onChange}
                      options={WEEKDAYS.map((value) => ({ value, label: t(`weekdays.${value}`) }))}
                    />
                  )}
                />
              </Field>
            ) : null}
            {frequency === 'MONTHLY' ? (
              <Field
                label={t('fields.dayOfMonth')}
                required
                hint={t('fields.dayOfMonthHint')}
                error={errors.dayOfMonth?.message}
              >
                <Controller
                  control={form.control}
                  name="dayOfMonth"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      options={MONTH_DAYS.map((value) => ({ value, label: value }))}
                    />
                  )}
                />
              </Field>
            ) : null}
            <Field
              label={t('fields.time')}
              required
              hint={t('fields.timeHint')}
              error={errors.timeOfDay?.message}
            >
              <Input {...form.register('timeOfDay')} type="time" step={60} className="tabular-nums" />
            </Field>
          </div>
          {periods.length > 0 ? (
            <Field label={t('fields.period')} required={required} error={errors.period?.message}>
              <Controller
                control={form.control}
                name="period"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      ...(required ? [] : [{ value: NO_PERIOD, label: t('periods.NONE') }]),
                      ...periods.map((value) => ({ value, label: t(`periods.${value}`) })),
                    ]}
                  />
                )}
              />
            </Field>
          ) : null}
          {schedule ? (
            <Controller
              control={form.control}
              name="active"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} label={t('fields.active')} />
              )}
            />
          ) : null}
          <p className="fga-caption text-admin-text-tertiary">{t('runsAs')}</p>
          {unmatched ? <FailureBanner title={t('saveFailedTitle')} error={save.error} /> : null}
        </form>
      </Dialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => (open ? undefined : onClose())}
        onReload={onClose}
        title={t('conflictTitle')}
        description={t('conflictBody')}
      />
    </>
  );
}

function DeleteScheduleDialog({ schedule, onClose }: { schedule: ReportSchedule; onClose: () => void }) {
  const t = useTranslations('reports.schedules');
  const remove = useDeleteSchedule();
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
        remove.mutate(schedule.id, {
          onSuccess: () => {
            notify.success(t('deleted', { name: schedule.name }));
            onClose();
          },
        })
      }
    >
      <p>{t('deleteBody', { name: schedule.name })}</p>
      {remove.error ? <FailureBanner title={t('deleteFailed')} error={remove.error} /> : null}
    </ConfirmDialog>
  );
}
