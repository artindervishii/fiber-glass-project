'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Select, type SelectOption } from '@/components/form/Select';
import { useCan } from '@/lib/auth/AccessProvider';
import type { CompanySettings, LeavePolicy } from './api';
import { wholeNumber } from './fields';
import { HolidaysCard } from './HolidaysCard';
import { CompanySettingsLoader } from './SettingsLoader';
import { SaveBar, SettingRow, SettingsCard, SettingsSectionHeader, UnitInput } from './SettingsUi';
import { usePolicyForm } from './usePolicyForm';
import { useRangeMessages } from './useRangeMessages';

/** Holiday calendars offered: Germany's national holidays and each federal state's. */
export const HOLIDAY_REGIONS = [
  'DE',
  'DE-BW',
  'DE-BY',
  'DE-BE',
  'DE-BB',
  'DE-HB',
  'DE-HH',
  'DE-HE',
  'DE-MV',
  'DE-NI',
  'DE-NW',
  'DE-RP',
  'DE-SL',
  'DE-SN',
  'DE-ST',
  'DE-SH',
  'DE-TH',
] as const;
type HolidayRegion = (typeof HOLIDAY_REGIONS)[number];

function isHolidayRegion(value: string): value is HolidayRegion {
  return (HOLIDAY_REGIONS as readonly string[]).includes(value);
}

interface LeaveValues {
  defaultHolidayRegion: string;
  leave: {
    annualLeaveDays: string;
    carryOverExpiryDay: string;
    carryOverExpiryMonth: string;
    sickCertificateRequiredFromDay: string;
    sickCertificateDueWorkingDays: string;
  };
}

const FIELDS = [
  'defaultHolidayRegion',
  'leave.annualLeaveDays',
  'leave.carryOverExpiryDay',
  'leave.carryOverExpiryMonth',
  'leave.sickCertificateRequiredFromDay',
  'leave.sickCertificateDueWorkingDays',
] as const;

function toValues(settings: CompanySettings): LeaveValues {
  const l = settings.leave;
  return {
    defaultHolidayRegion: settings.defaultHolidayRegion,
    leave: {
      annualLeaveDays: String(l.annualLeaveDays),
      carryOverExpiryDay: String(l.carryOverExpiryDay),
      carryOverExpiryMonth: String(l.carryOverExpiryMonth),
      sickCertificateRequiredFromDay: String(l.sickCertificateRequiredFromDay),
      sickCertificateDueWorkingDays: String(l.sickCertificateDueWorkingDays),
    },
  };
}

type LeaveChanges = Pick<
  LeavePolicy,
  | 'annualLeaveDays'
  | 'carryOverExpiryDay'
  | 'carryOverExpiryMonth'
  | 'sickCertificateRequiredFromDay'
  | 'sickCertificateDueWorkingDays'
>;

function toChanges(values: { defaultHolidayRegion: string; leave: LeaveChanges }, settings: CompanySettings) {
  return {
    defaultHolidayRegion: values.defaultHolidayRegion,
    leave: { ...settings.leave, ...values.leave },
  };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** "Germany · Saxony" for each calendar, and the stored one even when it is not in the list. */
function useRegionOptions(current: string | undefined): SelectOption[] {
  const t = useTranslations('settings.leave');
  const locale = useLocale();
  return useMemo(() => {
    const country = new Intl.DisplayNames([locale], { type: 'region' }).of('DE') ?? 'DE';
    const options: SelectOption[] = HOLIDAY_REGIONS.map((code) => ({
      value: code,
      label:
        code === 'DE' ? t('regions.DE') : t('holidays.regionName', { country, region: t(`regions.${code}`) }),
    }));
    if (current && !isHolidayRegion(current)) options.push({ value: current, label: current });
    return options;
  }, [t, locale, current]);
}

/** Settings · Leave: entitlement, carry-over, the holiday calendar and sick certificates. */
export function LeaveSection() {
  const t = useTranslations('settings.leave');
  const can = useCan();
  const header = <SettingsSectionHeader title={t('title')} description={t('description')} />;
  if (!can('settings.manage')) {
    return (
      <div className="flex flex-col gap-16">
        {header}
        <HolidaysCard />
      </div>
    );
  }
  return (
    <CompanySettingsLoader header={header} cards={3}>
      {(settings) => <LeaveForm settings={settings} />}
    </CompanySettingsLoader>
  );
}

function LeaveForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations('settings.leave');
  const tUnits = useTranslations('settings.units');
  const format = useFormatter();
  const messages = useRangeMessages();
  const monthId = useId();
  const schema = useMemo(
    () =>
      z.object({
        defaultHolidayRegion: z.string().regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/),
        leave: z.object({
          annualLeaveDays: wholeNumber(messages, 0, 366),
          carryOverExpiryDay: wholeNumber(messages, 1, 31),
          carryOverExpiryMonth: wholeNumber(messages, 1, 12),
          sickCertificateRequiredFromDay: wholeNumber(messages, 1, 30),
          sickCertificateDueWorkingDays: wholeNumber(messages, 0, 30),
        }),
      }),
    [messages],
  );
  const { form, onSubmit, status, saving, discard, conflict } = usePolicyForm({
    settings,
    schema,
    toValues,
    toChanges,
    fields: FIELDS,
  });
  const errors = form.formState.errors;
  const region = useWatch({ control: form.control, name: 'defaultHolidayRegion' });
  const regions = useRegionOptions(settings.defaultHolidayRegion);
  const months = range(1, 12).map((month) => ({
    value: String(month),
    label: format.dateTime(new Date(Date.UTC(2024, month - 1, 1)), { month: 'long', timeZone: 'UTC' }),
  }));
  const days = range(1, 31).map((day) => ({ value: String(day), label: String(day) }));
  const fromDays = range(1, 30).map((day) => ({ value: String(day), label: t('sick.fromDay', { day }) }));
  const dueDays = range(0, 30).map((days) => ({ value: String(days), label: t('sick.dueValue', { days }) }));

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-16">
      <SettingsSectionHeader title={t('title')} description={t('description')} status={status} />
      <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
        <SettingsCard title={t('entitlement.title')}>
          <SettingRow
            label={t('entitlement.annual')}
            hint={t('entitlement.annualHint')}
            error={errors.leave?.annualLeaveDays?.message}
          >
            <UnitInput {...form.register('leave.annualLeaveDays')} unit={tUnits('days')} />
          </SettingRow>
          <SettingRow
            label={t('entitlement.expiry')}
            hint={t('entitlement.expiryHint')}
            error={errors.leave?.carryOverExpiryDay?.message ?? errors.leave?.carryOverExpiryMonth?.message}
          >
            <Controller
              control={form.control}
              name="leave.carryOverExpiryDay"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={days}
                  className="w-setting-number"
                />
              )}
            />
            <Controller
              control={form.control}
              name="leave.carryOverExpiryMonth"
              render={({ field }) => (
                <Select
                  id={monthId}
                  value={field.value}
                  onValueChange={field.onChange}
                  options={months}
                  aria-label={t('entitlement.month')}
                  className="w-setting-control"
                />
              )}
            />
          </SettingRow>
        </SettingsCard>
        <HolidaysCard
          region={region}
          regionRow={
            <SettingRow label={t('holidays.region')} hint={t('holidays.regionHint')}>
              <Controller
                control={form.control}
                name="defaultHolidayRegion"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={regions}
                    className="w-setting-control"
                  />
                )}
              />
            </SettingRow>
          }
        />
        <SettingsCard title={t('sick.title')}>
          <SettingRow label={t('sick.requiredFrom')} hint={t('sick.requiredFromHint')}>
            <Controller
              control={form.control}
              name="leave.sickCertificateRequiredFromDay"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={fromDays}
                  className="w-setting-control"
                />
              )}
            />
          </SettingRow>
          <SettingRow label={t('sick.dueDays')} hint={t('sick.dueDaysHint')}>
            <Controller
              control={form.control}
              name="leave.sickCertificateDueWorkingDays"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={dueDays}
                  className="w-setting-control"
                />
              )}
            />
          </SettingRow>
        </SettingsCard>
      </fieldset>
      <SaveBar visible={form.formState.isDirty} saving={saving} onDiscard={discard} />
      <RecordChangedDialog {...conflict} />
    </form>
  );
}
