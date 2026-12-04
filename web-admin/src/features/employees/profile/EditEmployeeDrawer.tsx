'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { type Control, Controller, useForm } from 'react-hook-form';
import { Button } from '@/components/button/Button';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select, type SelectOption } from '@/components/form/Select';
import { Drawer } from '@/components/overlay/Drawer';
import { HOLIDAY_REGIONS } from '@/features/settings/LeaveSection';
import { ApiError, type FieldErrorCode } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { addMember, removeMember, teamKeys, useTeamOptions } from '../../teams/api';
import { hoursMinutes } from '../../working-hours/format';
import { type Employee, employeeKeys, useUpdateEmployee, useWorkSchedules } from '../api';
import {
  EDIT_FORM_FIELDS,
  type EditFormValues,
  editFormSchema,
  editValues,
  updateBody,
} from '../employeeForm';

const NO_TEAM = '__none';

/** Every IANA zone the browser knows, labelled with its current offset ("Europe/Berlin (GMT+1)"). */
function useTimeZoneOptions(current: string): SelectOption[] {
  const locale = useLocale();
  return useMemo(() => {
    const zones = [...Intl.supportedValuesOf('timeZone')];
    if (!zones.includes(current)) zones.push(current);
    const now = new Date();
    return zones.map((zone) => {
      const offset = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'shortOffset' })
        .formatToParts(now)
        .find((part) => part.type === 'timeZoneName')?.value;
      return { value: zone, label: offset ? `${zone} (${offset})` : zone };
    });
  }, [locale, current]);
}

/**
 * Mount it with a new `key` for each opening, so the form starts from the employee as last loaded.
 *
 * Edit employee (04 · Edit details): name, contact, employment, schedule, time zone and holiday region, and the
 * team for accounts that manage teams. The employee number never changes; roles have their own dialog. A stale
 * version (someone else saved first) shows "This record was changed elsewhere".
 */
export function EditEmployeeDrawer({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.edit');
  const tRegions = useTranslations('settings.leave.regions');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const queryClient = useQueryClient();
  const can = useCan();
  const formId = useId();
  const update = useUpdateEmployee(employee.id);
  const schedules = useWorkSchedules(open);
  const canTeams = can('teams.manage');
  const teams = useTeamOptions(open && canTeams);
  const zones = useTimeZoneOptions(employee.timeZone);
  const [teamId, setTeamId] = useState(employee.team?.id ?? NO_TEAM);
  const [failure, setFailure] = useState<unknown>();
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editFormSchema),
    defaultValues: editValues(employee),
    mode: 'onTouched',
  });
  const { register, control, handleSubmit, setError, formState } = form;

  const message = (field: keyof EditFormValues) => {
    const error = formState.errors[field];
    if (!error) return undefined;
    if (error.type === 'server') return error.message;
    return fieldMessage((error.message as FieldErrorCode | undefined) ?? undefined);
  };

  async function changeTeam() {
    const current = employee.team?.id;
    const next = teamId === NO_TEAM ? undefined : teamId;
    if (!canTeams || current === next) return;
    // Adding to a team moves the employee there; leaving every team removes them from the current one.
    if (next) await addMember(next, employee.id);
    else if (current) await removeMember(current, employee.id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: teamKeys.all }),
      queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
    ]);
  }

  const submit = handleSubmit(async (values) => {
    setFailure(undefined);
    setSaving(true);
    try {
      await update.mutateAsync(updateBody(employee, values));
      await changeTeam();
      notify.success(t('saved', { name: `${values.firstName} ${values.lastName}`.trim() }));
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError && error.isConflict && error.fieldErrors.length === 0) {
        setStale(true);
      } else if (!applyFieldErrors(error, setError, (code) => fieldMessage(code), EDIT_FORM_FIELDS)) {
        setFailure(error);
      }
    } finally {
      setSaving(false);
    }
  });

  const scheduleOptions = (schedules.data ?? []).map((schedule) => ({
    value: schedule.id,
    label: t('scheduleOption', { name: schedule.name, hours: hoursMinutes(schedule.weeklyMinutes) }),
  }));
  if (!scheduleOptions.some((option) => option.value === employee.workSchedule.id)) {
    scheduleOptions.unshift({
      value: employee.workSchedule.id,
      label: t('scheduleOption', {
        name: employee.workSchedule.name,
        hours: hoursMinutes(employee.workSchedule.weeklyMinutes),
      }),
    });
  }
  const teamOptions = [
    { value: NO_TEAM, label: t('noTeam') },
    ...(teams.data ?? []).map((team) => ({ value: team.id, label: team.name })),
  ];
  if (employee.team && !teamOptions.some((option) => option.value === employee.team?.id)) {
    teamOptions.push({ value: employee.team.id, label: employee.team.name });
  }

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        widthClassName="w-drawer-wide"
        title={t('title')}
        headerExtra={
          <span className="fga-caption text-admin-text-tertiary tabular-nums">{employee.employeeNumber}</span>
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" form={formId} variant="primary" loading={saving}>
              {t('save')}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-field-gap">
          {failure ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(failure)}
            </Banner>
          ) : null}
          <div className="grid gap-field-gap tablet:grid-cols-2">
            <Field label={t('firstName')} required error={message('firstName')}>
              <Input autoComplete="off" {...register('firstName')} />
            </Field>
            <Field label={t('lastName')} required error={message('lastName')}>
              <Input autoComplete="off" {...register('lastName')} />
            </Field>
          </div>
          <Field label={t('jobTitle')} optional error={message('jobTitle')}>
            <Input autoComplete="off" {...register('jobTitle')} />
          </Field>
          <div className="grid gap-field-gap tablet:grid-cols-2">
            <Field label={t('email')} optional hint={t('emailHint')} error={message('email')}>
              <Input type="email" autoComplete="off" {...register('email')} />
            </Field>
            <Field label={t('phone')} optional error={message('phone')}>
              <Input type="tel" autoComplete="off" {...register('phone')} />
            </Field>
          </div>
          {canTeams ? (
            <Field label={t('team')} hint={t('teamHint')}>
              <Select value={teamId} onValueChange={setTeamId} options={teamOptions} />
            </Field>
          ) : null}
          <Field
            label={t('schedule')}
            required
            hint={t('scheduleHint')}
            error={schedules.isError ? t('optionsFailed') : message('workScheduleId')}
          >
            <Controller
              control={control}
              name="workScheduleId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} options={scheduleOptions} />
              )}
            />
          </Field>
          <div className="grid gap-field-gap tablet:grid-cols-2">
            <OptionalDate
              control={control}
              name="hiredOn"
              label={t('startDate')}
              error={message('hiredOn')}
            />
            <OptionalDate
              control={control}
              name="leftOn"
              label={t('lastDay')}
              hint={t('lastDayHint')}
              error={message('leftOn')}
            />
          </div>
          <div className="grid gap-field-gap tablet:grid-cols-2">
            <Field label={t('timeZone')} required hint={t('timeZoneHint')} error={message('timeZone')}>
              <Controller
                control={control}
                name="timeZone"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} options={zones} />
                )}
              />
            </Field>
            <Field
              label={t('holidayRegion')}
              required
              hint={t('holidayRegionHint')}
              error={message('holidayRegion')}
            >
              <Controller
                control={control}
                name="holidayRegion"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={HOLIDAY_REGIONS.map((code) => ({ value: code, label: tRegions(code) }))}
                  />
                )}
              />
            </Field>
          </div>
          <Banner tone="info" title={t('auditedTitle')}>
            {t('auditedBody')}
          </Banner>
        </form>
      </Drawer>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
          void queryClient.invalidateQueries({ queryKey: employeeKeys.detail(employee.id) });
        }}
      />
    </>
  );
}

/** A date that may be left empty: the picker plus a Clear link once a day is chosen. */
function OptionalDate({
  control,
  name,
  label,
  hint,
  error,
}: {
  control: Control<EditFormValues>;
  name: 'hiredOn' | 'leftOn';
  label: string;
  hint?: string;
  error?: string;
}) {
  const t = useTranslations('common.actions');
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field
          label={label}
          optional
          hint={hint}
          error={error}
          aside={
            field.value ? (
              <Button variant="link" size="small" onClick={() => field.onChange(undefined)}>
                {t('clear')}
              </Button>
            ) : null
          }
        >
          <DatePicker value={field.value} onValueChange={field.onChange} />
        </Field>
      )}
    />
  );
}
