'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';
import { Controller, type FieldError, useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { Dialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { type DayOfWeek, useSaveWorkSchedule, WEEK_DAYS, type WorkSchedule } from './api';
import { durationText, scheduleDay } from './fields';
import { useWeekdayName } from './scheduleText';
import { UnitInput } from './SettingsUi';
import { useRangeMessages } from './useRangeMessages';

const FORM_ID = 'work-schedule-form';

/**
 * Day, target, start, end: the same columns for the header and every weekday. Below the tablet width the weekday
 * takes its own line, so the three fields share the whole width.
 */
const DAY_GRID =
  'grid grid-cols-3 items-center gap-x-8 tablet:grid-cols-[minmax(0,1fr)_repeat(3,var(--container-setting-number-wide))]';

/** Narrow time fields leave out the clock button (touch browsers open their own picker), so "07:00 AM" fits. */
const TIME_INPUT = 'tabular-nums max-tablet:[&::-webkit-calendar-picker-indicator]:hidden';

/** A server field error on a weekday (`days[2].startTime`) as the form names it (`days.WEDNESDAY.start`). */
const DAY_FIELD = /^days\[(\d)\]\.(targetMinutes|startTime|endTime)$/;
const DAY_FIELD_KEYS = { targetMinutes: 'target', startTime: 'start', endTime: 'end' } as const;

/** Add or edit a working schedule: a name, the contracted time per weekday and, optionally, its start and end. */
export function ScheduleDialog({
  open,
  onOpenChange,
  schedule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The schedule to edit; absent to add one. */
  schedule?: WorkSchedule;
}) {
  const t = useTranslations('settings.workingTime.schedules.dialog');
  const tCommon = useTranslations('common.actions');
  const save = useSaveWorkSchedule();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={schedule ? t('editTitle') : t('newTitle')}
      subtitle={t('subtitle')}
      busy={save.isPending}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={save.isPending}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={save.isPending}>
            {schedule ? t('save') : t('create')}
          </Button>
        </>
      }
    >
      {open ? <ScheduleForm schedule={schedule} save={save} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

function ScheduleForm({
  schedule,
  save,
  onDone,
}: {
  schedule?: WorkSchedule;
  save: ReturnType<typeof useSaveWorkSchedule>;
  onDone: () => void;
}) {
  const t = useTranslations('settings.workingTime.schedules.dialog');
  const tSettings = useTranslations('settings');
  const tUnits = useTranslations('settings.units');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const range = useRangeMessages();
  const weekday = useWeekdayName();

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, tSettings('validation.required'))
          .max(100, tSettings('validation.tooLong', { max: 100 })),
        description: z
          .string()
          .trim()
          .max(500, tSettings('validation.tooLong', { max: 500 })),
        active: z.boolean(),
        days: z.object(
          Object.fromEntries(
            WEEK_DAYS.map((day) => [
              day,
              scheduleDay(range, {
                time: tSettings('validation.clockTime'),
                pair: tSettings('validation.shiftPair'),
                differ: tSettings('validation.shiftDiffer'),
              }),
            ]),
          ) as Record<DayOfWeek, ReturnType<typeof scheduleDay>>,
        ),
      }),
    [tSettings, range],
  );
  type Input = z.input<typeof schema>;
  type Output = z.output<typeof schema>;

  const form = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: schedule?.name ?? '',
      description: schedule?.description ?? '',
      active: schedule?.active ?? true,
      days: Object.fromEntries(
        WEEK_DAYS.map((day) => {
          const saved = schedule?.days.find((d) => d.dayOfWeek === day);
          return [
            day,
            {
              target: durationText(saved?.targetMinutes ?? 0),
              start: saved?.startTime ?? '',
              end: saved?.endTime ?? '',
            },
          ];
        }),
      ) as Input['days'],
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    const input = {
      name: values.name,
      description: values.description === '' ? undefined : values.description,
      active: values.active,
      days: WEEK_DAYS.map((day) => ({ dayOfWeek: day, ...values.days[day] })),
    };
    save.mutate(
      { schedule, input },
      {
        onSuccess: () => {
          notify.success(schedule ? t('saved') : t('created'));
          onDone();
        },
        onError: (thrown) => {
          const error = ApiError.fromThrown(thrown);
          if (error.code === 'VALIDATION_FAILED') {
            let matched = applyFieldErrors(error, form.setError, fieldMessage, ['name', 'description']);
            for (const fieldError of error.fieldErrors) {
              const match = DAY_FIELD.exec(fieldError.field);
              const day = match ? WEEK_DAYS[Number(match[1])] : undefined;
              if (!match || !day) continue;
              const key = DAY_FIELD_KEYS[match[2] as keyof typeof DAY_FIELD_KEYS];
              form.setError(`days.${day}.${key}`, { type: 'server', message: fieldMessage(fieldError.code) });
              matched = true;
            }
            if (matched) return;
          }
          notify.error(t('failed', { reason: errorMessage(error) }));
        },
      },
    );
  });

  return (
    <form id={FORM_ID} noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-16">
      <fieldset disabled={save.isPending} className="flex min-w-0 flex-col gap-16">
        <Field label={t('name')} error={errors.name?.message}>
          <Input {...form.register('name')} autoFocus />
        </Field>
        <Field label={t('description')} optional error={errors.description?.message}>
          <Textarea {...form.register('description')} rows={2} />
        </Field>
        <fieldset className="flex min-w-0 flex-col gap-8">
          <legend className="mb-4 fg-label-caption text-text-primary">{t('days')}</legend>
          <p className="fga-caption text-admin-text-tertiary">{t('timesHint')}</p>
          <div aria-hidden className={`${DAY_GRID} fga-label text-admin-text-tertiary`}>
            <span className="max-tablet:hidden">{t('day')}</span>
            <span>{t('target')}</span>
            <span>{t('start')}</span>
            <span>{t('end')}</span>
          </div>
          {WEEK_DAYS.map((day) => (
            <DayRow
              key={day}
              day={day}
              fields={{
                target: form.register(`days.${day}.target`),
                start: form.register(`days.${day}.start`),
                end: form.register(`days.${day}.end`),
              }}
              errors={errors.days?.[day]}
              hoursUnit={tUnits('hours')}
              weekday={weekday}
            />
          ))}
        </fieldset>
        {schedule ? (
          <div className="flex flex-col gap-2">
            <Controller
              control={form.control}
              name="active"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} label={t('active')} />
              )}
            />
            <p className="fga-caption text-admin-text-tertiary">{t('activeHint')}</p>
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}

type DayField = 'target' | 'start' | 'end';

/** One weekday: its target and optional start and end, with the first of their errors below. */
function DayRow({
  day,
  fields,
  errors,
  hoursUnit,
  weekday,
}: {
  day: DayOfWeek;
  fields: Record<DayField, UseFormRegisterReturn>;
  errors?: Partial<Record<DayField, FieldError>>;
  hoursUnit: string;
  weekday: ReturnType<typeof useWeekdayName>;
}) {
  const t = useTranslations('settings.workingTime.schedules.dialog');
  const errorId = useId();
  const name = weekday(day, 'long');
  const error = errors?.target?.message ?? errors?.start?.message ?? errors?.end?.message;
  const describedBy = error ? errorId : undefined;
  return (
    <div className={`${DAY_GRID} gap-y-4`}>
      <span className="fga-body-strong text-text-primary max-tablet:col-span-full">
        {weekday(day, 'short')}
      </span>
      <UnitInput
        {...fields.target}
        unit={hoursUnit}
        className="w-full"
        aria-label={`${name} · ${t('target')}`}
        invalid={Boolean(errors?.target)}
        aria-describedby={describedBy}
      />
      <Input
        {...fields.start}
        type="time"
        step={60}
        className={TIME_INPUT}
        aria-label={`${name} · ${t('start')}`}
        invalid={Boolean(errors?.start)}
        aria-describedby={describedBy}
      />
      <Input
        {...fields.end}
        type="time"
        step={60}
        className={TIME_INPUT}
        aria-label={`${name} · ${t('end')}`}
        invalid={Boolean(errors?.end)}
        aria-describedby={describedBy}
      />
      {error ? (
        <p id={errorId} className="col-span-full flex items-center gap-4 fga-label text-status-danger-text">
          <CircleAlert aria-hidden className="size-12 shrink-0" strokeWidth={2} />
          {error}
        </p>
      ) : null}
    </div>
  );
}
