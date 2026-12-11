'use client';

import { Pencil, Plus, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Badge } from '@/components/feedback/StatusBadge';
import { EmptyState } from '@/components/feedback/States';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Select } from '@/components/form/Select';
import { MenuItem } from '@/components/overlay/Menu';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { TwoLineCell } from '@/components/table/cells';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  type AttendancePolicy,
  type CompanySettings,
  settingsUpdate,
  useCompanySettings,
  useSaveCompanySettings,
  useWorkSchedules,
  type WorkReminderSettings,
  type WorkSchedule,
} from './api';
import { duration, durationText, wholeNumber } from './fields';
import { ScheduleDialog } from './ScheduleDialog';
import { useScheduleText } from './scheduleText';
import { CompanySettingsLoader } from './SettingsLoader';
import { RowText, SaveBar, SettingRow, SettingsCard, SettingsSectionHeader, UnitInput } from './SettingsUi';
import { usePolicyForm } from './usePolicyForm';
import { useRangeMessages } from './useRangeMessages';

type OvertimeRule = AttendancePolicy['overtimeRule'];
const OVERTIME_RULES: readonly OvertimeRule[] = ['AFTER_WEEKLY_TARGET', 'AFTER_DAILY_TARGET'];

interface WorkingTimeValues {
  attendance: {
    breakAfterMinutes: string;
    breakRequiredMinutes: string;
    extendedBreakAfterMinutes: string;
    extendedBreakRequiredMinutes: string;
    minBreakSeconds: string;
    overtimeRule: OvertimeRule;
    nearLimitMinutes: string;
    dailyLimitMinutes: string;
  };
  workReminders: { enabled: boolean; followUpMinutes: string };
}

const FIELDS = [
  'attendance.breakAfterMinutes',
  'attendance.breakRequiredMinutes',
  'attendance.extendedBreakAfterMinutes',
  'attendance.extendedBreakRequiredMinutes',
  'attendance.minBreakSeconds',
  'attendance.overtimeRule',
  'attendance.nearLimitMinutes',
  'attendance.dailyLimitMinutes',
  'workReminders.enabled',
  'workReminders.followUpMinutes',
] as const;

function toValues(settings: CompanySettings): WorkingTimeValues {
  const a = settings.attendance;
  return {
    attendance: {
      breakAfterMinutes: durationText(a.breakAfterMinutes),
      breakRequiredMinutes: String(a.breakRequiredMinutes),
      extendedBreakAfterMinutes: durationText(a.extendedBreakAfterMinutes),
      extendedBreakRequiredMinutes: String(a.extendedBreakRequiredMinutes),
      minBreakSeconds: String(a.minBreakSeconds),
      overtimeRule: a.overtimeRule,
      nearLimitMinutes: durationText(a.nearLimitMinutes),
      dailyLimitMinutes: durationText(a.dailyLimitMinutes),
    },
    workReminders: {
      enabled: settings.workReminders.enabled,
      followUpMinutes: String(settings.workReminders.followUpMinutes),
    },
  };
}

type WorkingTimeChanges = Pick<
  AttendancePolicy,
  | 'breakAfterMinutes'
  | 'breakRequiredMinutes'
  | 'extendedBreakAfterMinutes'
  | 'extendedBreakRequiredMinutes'
  | 'minBreakSeconds'
  | 'overtimeRule'
  | 'nearLimitMinutes'
  | 'dailyLimitMinutes'
>;

function toChanges(
  values: { attendance: WorkingTimeChanges; workReminders: WorkReminderSettings },
  settings: CompanySettings,
) {
  return {
    attendance: { ...settings.attendance, ...values.attendance },
    workReminders: values.workReminders,
  };
}

/** Settings · Working time: the working schedules, break rules, overtime, the daily limit and work reminders. */
export function WorkingTimeSection() {
  const t = useTranslations('settings.workingTime');
  const can = useCan();
  const header = <SettingsSectionHeader title={t('title')} description={t('description')} />;
  if (!can('settings.manage')) {
    return (
      <div className="flex flex-col gap-16">
        {header}
        <SchedulesCard />
      </div>
    );
  }
  return (
    <CompanySettingsLoader header={header} cards={4}>
      {(settings) => <WorkingTimeForm settings={settings} />}
    </CompanySettingsLoader>
  );
}

function WorkingTimeForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations('settings.workingTime');
  const tValidation = useTranslations('settings.validation');
  const tUnits = useTranslations('settings.units');
  const can = useCan();
  const range = useRangeMessages();
  const schema = useMemo(
    () =>
      z.object({
        attendance: z
          .object({
            breakAfterMinutes: duration(range, 1, 1440),
            breakRequiredMinutes: wholeNumber(range, 0, 240),
            extendedBreakAfterMinutes: duration(range, 1, 1440),
            extendedBreakRequiredMinutes: wholeNumber(range, 0, 240),
            minBreakSeconds: wholeNumber(range, 0, 3600),
            overtimeRule: z.enum(OVERTIME_RULES),
            nearLimitMinutes: duration(range, 1, 1440),
            dailyLimitMinutes: duration(range, 1, 1440),
          })
          .refine((a) => a.extendedBreakAfterMinutes >= a.breakAfterMinutes, {
            path: ['extendedBreakAfterMinutes'],
            message: tValidation('extendedBreakAfter'),
          })
          .refine((a) => a.extendedBreakRequiredMinutes >= a.breakRequiredMinutes, {
            path: ['extendedBreakRequiredMinutes'],
            message: tValidation('extendedBreakRequired'),
          })
          .refine((a) => a.nearLimitMinutes <= a.dailyLimitMinutes, {
            path: ['nearLimitMinutes'],
            message: tValidation('nearLimit'),
          }),
        workReminders: z.object({
          enabled: z.boolean(),
          followUpMinutes: wholeNumber(range, 5, 120),
        }),
      }),
    [range, tValidation],
  );
  const { form, onSubmit, status, saving, discard, conflict } = usePolicyForm({
    settings,
    schema,
    toValues,
    toChanges,
    fields: FIELDS,
  });
  const errors = form.formState.errors.attendance;
  const reminderErrors = form.formState.errors.workReminders;
  const { register } = form;
  const breakRequiredId = useId();
  const extendedRequiredId = useId();

  return (
    <>
      <SettingsSectionHeader title={t('title')} description={t('description')} status={status} />
      {can('schedules.manage') ? <SchedulesCard settings={settings} /> : null}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-16">
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
          <SettingsCard title={t('breaks.title')}>
            <SettingRow
              label={t('breaks.first')}
              hint={t('breaks.firstHint')}
              error={errors?.breakAfterMinutes?.message ?? errors?.breakRequiredMinutes?.message}
            >
              <RowText>{t('breaks.after')}</RowText>
              <UnitInput {...register('attendance.breakAfterMinutes')} unit={tUnits('hours')} />
              <RowText>{t('breaks.atLeast')}</RowText>
              <UnitInput
                {...register('attendance.breakRequiredMinutes')}
                id={breakRequiredId}
                unit={tUnits('minutes')}
                aria-label={`${t('breaks.first')} · ${t('breaks.atLeast')}`}
              />
            </SettingRow>
            <SettingRow
              label={t('breaks.extended')}
              hint={t('breaks.extendedHint')}
              error={
                errors?.extendedBreakAfterMinutes?.message ?? errors?.extendedBreakRequiredMinutes?.message
              }
            >
              <RowText>{t('breaks.after')}</RowText>
              <UnitInput {...register('attendance.extendedBreakAfterMinutes')} unit={tUnits('hours')} />
              <RowText>{t('breaks.atLeast')}</RowText>
              <UnitInput
                {...register('attendance.extendedBreakRequiredMinutes')}
                id={extendedRequiredId}
                unit={tUnits('minutes')}
                aria-label={`${t('breaks.extended')} · ${t('breaks.atLeast')}`}
              />
            </SettingRow>
            <SettingRow
              label={t('breaks.minBreak')}
              hint={t('breaks.minBreakHint')}
              error={errors?.minBreakSeconds?.message}
            >
              <UnitInput {...register('attendance.minBreakSeconds')} unit={tUnits('seconds')} />
            </SettingRow>
          </SettingsCard>
          <SettingsCard title={t('overtime.title')}>
            <SettingRow label={t('overtime.rule')} hint={t('overtime.ruleHint')}>
              <Controller
                control={form.control}
                name="attendance.overtimeRule"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={OVERTIME_RULES.map((rule) => ({ value: rule, label: t(`overtime.${rule}`) }))}
                    className="w-auto max-w-full min-w-setting-control"
                  />
                )}
              />
            </SettingRow>
            <SettingRow
              label={t('overtime.nearLimit')}
              hint={t('overtime.nearLimitHint')}
              error={errors?.nearLimitMinutes?.message}
            >
              <UnitInput {...register('attendance.nearLimitMinutes')} unit={tUnits('hours')} />
            </SettingRow>
            <SettingRow
              label={t('overtime.dailyLimit')}
              hint={t('overtime.dailyLimitHint')}
              error={errors?.dailyLimitMinutes?.message}
            >
              <UnitInput {...register('attendance.dailyLimitMinutes')} unit={tUnits('hours')} />
            </SettingRow>
          </SettingsCard>
          <SettingsCard title={t('reminders.title')}>
            <SettingRow label={t('reminders.enabled')} hint={t('reminders.enabledHint')}>
              <Controller
                control={form.control}
                name="workReminders.enabled"
                render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
              />
            </SettingRow>
            <SettingRow
              label={t('reminders.followUp')}
              hint={t('reminders.followUpHint')}
              error={reminderErrors?.followUpMinutes?.message}
            >
              <RowText>{t('breaks.after')}</RowText>
              <UnitInput {...register('workReminders.followUpMinutes')} unit={tUnits('minutes')} />
            </SettingRow>
          </SettingsCard>
        </fieldset>
        <SaveBar visible={form.formState.isDirty} saving={saving} onDiscard={discard} />
      </form>
      <RecordChangedDialog {...conflict} />
    </>
  );
}

/** The working schedules: add and edit them; with settings.manage, choose the default for new employees. */
function SchedulesCard({ settings }: { settings?: CompanySettings }) {
  const t = useTranslations('settings.workingTime.schedules');
  const errorMessage = useErrorMessage();
  const query = useWorkSchedules();
  const scheduleText = useScheduleText();
  const saveSettings = useSaveCompanySettings();
  const settingsQuery = useCompanySettings(settings !== undefined);
  const [dialog, setDialog] = useState<{ schedule?: WorkSchedule } | null>(null);
  const [conflict, setConflict] = useState(false);
  const defaultId = settings?.defaultWorkScheduleId;

  const columns = useMemo(() => {
    const helper = dataTableColumns<WorkSchedule>();
    return helper.columns([
      helper.accessor('name', {
        header: t('columns.name'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-8">
            <TwoLineCell primary={row.original.name} secondary={row.original.description} />
            {row.original.id === defaultId ? <Badge tone="accent">{t('default')}</Badge> : null}
            {!row.original.active ? <Badge tone="neutral">{t('inactive')}</Badge> : null}
          </div>
        ),
      }),
      helper.display({
        id: 'days',
        header: t('columns.days'),
        cell: ({ row }) => {
          const text = scheduleText(row.original);
          return <TwoLineCell primary={text.days} secondary={text.times} />;
        },
      }),
      helper.display({
        id: 'daily',
        header: t('columns.daily'),
        meta: { align: 'right' },
        cell: ({ row }) => scheduleText(row.original).daily,
      }),
      helper.accessor('weeklyMinutes', {
        header: t('columns.weekly'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => scheduleText(row.original).weekly,
      }),
    ]);
  }, [t, scheduleText, defaultId]);

  function makeDefault(schedule: WorkSchedule) {
    if (!settings) return;
    saveSettings.mutate(settingsUpdate(settings, { defaultWorkScheduleId: schedule.id }), {
      onSuccess: () => notify.success(t('defaultSaved', { name: schedule.name })),
      onError: (thrown) => {
        const error = ApiError.fromThrown(thrown);
        if (error.isConflict) setConflict(true);
        else notify.error(errorMessage(error));
      },
    });
  }

  return (
    <>
      <DataTable
        label={t('title')}
        toolbar={
          <>
            <h3 className="min-w-0 flex-1 fga-heading-card text-text-primary">{t('title')}</h3>
            <Button icon={<Plus strokeWidth={1.75} />} onClick={() => setDialog({})}>
              {t('add')}
            </Button>
          </>
        }
        columns={columns}
        data={query.data ?? []}
        getRowId={(schedule) => schedule.id}
        status={query.status}
        error={query.error}
        onRetry={() => void query.refetch()}
        loadingRows={3}
        empty={<EmptyState title={t('empty')}>{t('emptyBody')}</EmptyState>}
        rowActions={(schedule) => (
          <>
            <MenuItem icon={<Pencil strokeWidth={1.75} />} onSelect={() => setDialog({ schedule })}>
              {t('edit')}
            </MenuItem>
            {settings && schedule.id !== defaultId && schedule.active ? (
              <MenuItem
                icon={<Star strokeWidth={1.75} />}
                disabled={saveSettings.isPending}
                onSelect={() => makeDefault(schedule)}
              >
                {t('makeDefault')}
              </MenuItem>
            ) : null}
          </>
        )}
      />
      <ScheduleDialog
        open={dialog !== null}
        onOpenChange={(open) => (open ? undefined : setDialog(null))}
        schedule={dialog?.schedule}
      />
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        reloading={settingsQuery.isFetching}
        onReload={() => void settingsQuery.refetch().then(() => setConflict(false))}
      />
    </>
  );
}
