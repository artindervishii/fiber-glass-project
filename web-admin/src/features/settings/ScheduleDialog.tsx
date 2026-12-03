'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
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
import { duration, durationText } from './fields';
import { useWeekdayName } from './scheduleText';
import { UnitInput } from './SettingsUi';
import { useRangeMessages } from './useRangeMessages';

const FORM_ID = 'work-schedule-form';

/** Add or edit a working schedule: a name and the contracted time per weekday. */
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
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={save.isPending}>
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
          Object.fromEntries(WEEK_DAYS.map((day) => [day, duration(range, 0, 1440)])) as Record<
            DayOfWeek,
            ReturnType<typeof duration>
          >,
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
        WEEK_DAYS.map((day) => [
          day,
          durationText(schedule?.days.find((d) => d.dayOfWeek === day)?.targetMinutes ?? 0),
        ]),
      ) as Input['days'],
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    const input = {
      name: values.name,
      description: values.description === '' ? undefined : values.description,
      active: values.active,
      days: WEEK_DAYS.map((day) => ({ dayOfWeek: day, targetMinutes: values.days[day] })),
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
          if (
            error.code === 'VALIDATION_FAILED' &&
            applyFieldErrors(error, form.setError, fieldMessage, ['name', 'description'])
          ) {
            return;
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
          <legend className="mb-8 fg-label-caption text-text-primary">{t('days')}</legend>
          <div className="grid grid-cols-2 gap-12 tablet:grid-cols-4 desktop:grid-cols-7">
            {WEEK_DAYS.map((day) => (
              <Field
                key={day}
                label={weekday(day, 'short')}
                error={errors.days?.[day]?.message}
                className="min-w-0"
              >
                <UnitInput {...form.register(`days.${day}`)} unit={tUnits('hours')} className="w-full" />
              </Field>
            ))}
          </div>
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
