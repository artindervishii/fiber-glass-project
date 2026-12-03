'use client';

import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Switch } from '@/components/form/Choice';
import type { CompanySettings } from './api';
import { CompanySettingsLoader } from './SettingsLoader';
import { SaveBar, SettingRow, SettingsCard, SettingsSectionHeader } from './SettingsUi';
import { usePolicyForm } from './usePolicyForm';

const schema = z.object({
  attendance: z.object({
    locationRequiredToStart: z.boolean(),
    autoStopUnconfirmedAtMidnight: z.boolean(),
  }),
});
type LocationValues = z.infer<typeof schema>;

const FIELDS = ['attendance.locationRequiredToStart', 'attendance.autoStopUnconfirmedAtMidnight'] as const;

function toValues(settings: CompanySettings): LocationValues {
  return {
    attendance: {
      locationRequiredToStart: settings.attendance.locationRequiredToStart,
      autoStopUnconfirmedAtMidnight: settings.attendance.autoStopUnconfirmedAtMidnight,
    },
  };
}

function toChanges(values: LocationValues, settings: CompanySettings) {
  return { attendance: { ...settings.attendance, ...values.attendance } };
}

/**
 * Settings · Location: whether starting work needs a location, and what happens to sessions nobody stopped.
 * The location is only ever recorded at start and stop; the notice says so and has no switch.
 */
export function LocationSection() {
  const t = useTranslations('settings.location');
  return (
    <CompanySettingsLoader
      header={<SettingsSectionHeader title={t('title')} description={t('description')} />}
    >
      {(settings) => <LocationForm settings={settings} />}
    </CompanySettingsLoader>
  );
}

function LocationForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations('settings.location');
  const { form, onSubmit, status, saving, discard, conflict } = usePolicyForm({
    settings,
    schema,
    toValues,
    toChanges,
    fields: FIELDS,
  });
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-16">
      <SettingsSectionHeader title={t('title')} description={t('description')} status={status} />
      <Banner tone="info" icon={MapPin} title={t('noticeTitle')}>
        {t('noticeBody')}
      </Banner>
      <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
        <SettingsCard title={t('gpsTitle')}>
          <SettingRow label={t('required')} hint={t('requiredHint')}>
            <Controller
              control={form.control}
              name="attendance.locationRequiredToStart"
              render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
            />
          </SettingRow>
        </SettingsCard>
        <SettingsCard title={t('clockOutTitle')}>
          <SettingRow label={t('autoStop')} hint={t('autoStopHint')}>
            <Controller
              control={form.control}
              name="attendance.autoStopUnconfirmedAtMidnight"
              render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
            />
          </SettingRow>
        </SettingsCard>
      </fieldset>
      <SaveBar visible={form.formState.isDirty} saving={saving} onDiscard={discard} />
      <RecordChangedDialog {...conflict} />
    </form>
  );
}
