'use client';

import { Mail, Phone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Card } from '@/components/data/Card';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select, type SelectOption } from '@/components/form/Select';
import { LOCALES } from '@/i18n/config';
import type { CompanySettings } from './api';
import { CompanySettingsLoader } from './SettingsLoader';
import { SaveBar, SettingRow, SettingsCard, SettingsSectionHeader } from './SettingsUi';
import { CompanyLogo } from './CompanyLogo';
import { COUNTRY_CODES } from './countries';
import { usePolicyForm } from './usePolicyForm';

type Language = (typeof LOCALES)[number];

interface CompanyValues {
  companyName: string;
  supportEmail: string;
  supportPhone: string;
  commercialRegister: string;
  addressStreet: string;
  addressPostcode: string;
  companyCity: string;
  /** ISO 3166-1 alpha-2, or '' when not set. */
  addressCountry: string;
  defaultLanguage: Language;
  defaultTimeZone: string;
}

const FIELDS = [
  'companyName',
  'supportEmail',
  'supportPhone',
  'commercialRegister',
  'addressStreet',
  'addressPostcode',
  'companyCity',
  'addressCountry',
  'defaultLanguage',
  'defaultTimeZone',
] as const;

function isLanguage(value: string): value is Language {
  return (LOCALES as readonly string[]).includes(value);
}

function toValues(settings: CompanySettings): CompanyValues {
  return {
    companyName: settings.companyName,
    supportEmail: settings.supportEmail ?? '',
    supportPhone: settings.supportPhone ?? '',
    commercialRegister: settings.commercialRegister ?? '',
    addressStreet: settings.addressStreet ?? '',
    addressPostcode: settings.addressPostcode ?? '',
    companyCity: settings.companyCity ?? '',
    addressCountry: settings.addressCountry ?? '',
    defaultLanguage: isLanguage(settings.defaultLanguage) ? settings.defaultLanguage : 'de',
    defaultTimeZone: settings.defaultTimeZone,
  };
}

/** An empty optional field is left out of the request, as the contract wants. */
function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function toChanges(values: CompanyValues) {
  return {
    companyName: values.companyName.trim(),
    supportEmail: optional(values.supportEmail),
    supportPhone: optional(values.supportPhone),
    companyCity: optional(values.companyCity),
    // These four keep their value when absent, so an emptied field is sent as '' to clear it.
    commercialRegister: values.commercialRegister.trim(),
    addressStreet: values.addressStreet.trim(),
    addressPostcode: values.addressPostcode.trim(),
    addressCountry: values.addressCountry,
    defaultLanguage: values.defaultLanguage,
    defaultTimeZone: values.defaultTimeZone,
  };
}

/** Select value for "no country": Radix selects can't hold an empty value. */
const NO_COUNTRY = 'NONE';

/** Countries named in the reader's language, sorted by name, after a "Not set" choice. */
function useCountryOptions(): SelectOption[] {
  const locale = useLocale();
  const t = useTranslations('settings.company');
  return useMemo(() => {
    const names = new Intl.DisplayNames(locale, { type: 'region' });
    const collator = new Intl.Collator(locale);
    const countries = COUNTRY_CODES.map((code) => ({ value: code, label: names.of(code) ?? code })).sort(
      (a, b) => collator.compare(a.label, b.label),
    );
    return [{ value: NO_COUNTRY, label: t('countryNotSet') }, ...countries];
  }, [locale, t]);
}

/** Every IANA zone the browser knows, labelled with its current offset ("Europe/Berlin (GMT+1)"). */
function useTimeZoneOptions(current: string): SelectOption[] {
  const locale = useLocale();
  return useMemo(() => {
    const zones = Intl.supportedValuesOf('timeZone');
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

/** Settings · Company: logo, name, register, contact details, address, default language and time zone. */
export function CompanySection() {
  const t = useTranslations('settings.company');
  return (
    <CompanySettingsLoader
      header={<SettingsSectionHeader title={t('title')} description={t('description')} />}
    >
      {(settings) => <CompanyForm settings={settings} />}
    </CompanySettingsLoader>
  );
}

function CompanyForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations('settings.company');
  const tSettings = useTranslations('settings');
  const tLanguages = useTranslations('shell.languages');
  const schema = useMemo(
    () =>
      z.object({
        companyName: z
          .string()
          .trim()
          .min(1, tSettings('validation.required'))
          .max(200, tSettings('validation.tooLong', { max: 200 })),
        supportEmail: z
          .string()
          .trim()
          .max(254, tSettings('validation.tooLong', { max: 254 }))
          .refine((v) => v === '' || z.email().safeParse(v).success, tSettings('validation.email')),
        supportPhone: z
          .string()
          .trim()
          .max(50, tSettings('validation.tooLong', { max: 50 })),
        commercialRegister: z
          .string()
          .trim()
          .max(100, tSettings('validation.tooLong', { max: 100 })),
        addressStreet: z
          .string()
          .trim()
          .max(200, tSettings('validation.tooLong', { max: 200 })),
        addressPostcode: z
          .string()
          .trim()
          .max(20, tSettings('validation.tooLong', { max: 20 })),
        companyCity: z
          .string()
          .trim()
          .max(100, tSettings('validation.tooLong', { max: 100 })),
        addressCountry: z.union([z.literal(''), z.enum(COUNTRY_CODES)]),
        defaultLanguage: z.enum(LOCALES),
        defaultTimeZone: z.string().min(1),
      }),
    [tSettings],
  );
  const { form, onSubmit, status, saving, discard, conflict } = usePolicyForm({
    settings,
    schema,
    toValues,
    toChanges,
    fields: FIELDS,
  });
  const { errors, isDirty } = form.formState;
  const zones = useTimeZoneOptions(settings.defaultTimeZone);
  const countries = useCountryOptions();
  const languages = LOCALES.map((code) => ({
    value: code,
    label: <span lang={code}>{tLanguages(code)}</span>,
  }));

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-16">
      <SettingsSectionHeader title={t('title')} description={t('description')} status={status} />
      <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
        <Card title={t('companyCard')} bodyClassName="flex flex-col gap-16">
          <div className="border-b border-admin-border-default pb-16">
            <CompanyLogo logo={settings.logo} companyName={settings.companyName} />
          </div>
          <div className="grid gap-16 tablet:grid-cols-2">
            <Field label={t('name')} error={errors.companyName?.message}>
              <Input {...form.register('companyName')} autoComplete="organization" />
            </Field>
            <Field label={t('register')} optional error={errors.commercialRegister?.message}>
              <Input {...form.register('commercialRegister')} autoComplete="off" />
            </Field>
            <Field label={t('email')} optional error={errors.supportEmail?.message}>
              <Input
                {...form.register('supportEmail')}
                type="email"
                autoComplete="email"
                leadingIcon={<Mail strokeWidth={1.75} />}
              />
            </Field>
            <Field label={t('phone')} optional error={errors.supportPhone?.message}>
              <Input
                {...form.register('supportPhone')}
                type="tel"
                autoComplete="tel"
                leadingIcon={<Phone strokeWidth={1.75} />}
              />
            </Field>
          </div>
        </Card>
        <Card title={t('addressCard')}>
          <div className="grid gap-16 tablet:grid-cols-2">
            <Field
              label={t('street')}
              optional
              error={errors.addressStreet?.message}
              className="tablet:col-span-2"
            >
              <Input {...form.register('addressStreet')} autoComplete="street-address" />
            </Field>
            <Field label={t('postcode')} optional error={errors.addressPostcode?.message}>
              <Input {...form.register('addressPostcode')} autoComplete="postal-code" />
            </Field>
            <Field label={t('town')} optional error={errors.companyCity?.message}>
              <Input {...form.register('companyCity')} autoComplete="address-level2" />
            </Field>
            <Field
              label={t('country')}
              optional
              error={errors.addressCountry?.message}
              className="tablet:col-span-2"
            >
              <Controller
                control={form.control}
                name="addressCountry"
                render={({ field }) => (
                  <Select
                    value={field.value === '' ? NO_COUNTRY : field.value}
                    onValueChange={(value) => field.onChange(value === NO_COUNTRY ? '' : value)}
                    options={countries}
                  />
                )}
              />
            </Field>
          </div>
        </Card>
        <SettingsCard title={t('languageCard')}>
          <SettingRow label={t('defaultLanguage')} hint={t('defaultLanguageHint')}>
            <Controller
              control={form.control}
              name="defaultLanguage"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={languages}
                  className="w-setting-control"
                />
              )}
            />
          </SettingRow>
          <SettingRow label={t('timeZone')} hint={t('timeZoneHint')}>
            <Controller
              control={form.control}
              name="defaultTimeZone"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={zones}
                  className="w-setting-control"
                />
              )}
            />
          </SettingRow>
        </SettingsCard>
      </fieldset>
      <SaveBar visible={isDirty} saving={saving} onDiscard={discard} />
      <RecordChangedDialog {...conflict} />
    </form>
  );
}
