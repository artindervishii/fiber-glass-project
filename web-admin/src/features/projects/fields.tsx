'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { DatePicker } from '@/components/date/DatePicker';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select } from '@/components/form/Select';
import { Textarea } from '@/components/form/Textarea';
import type { CreateJobSiteInput, JobSite, Project, ProjectStatus } from './api';
import { parseCoordinate } from './projectView';

/*
 * The fields of a project and of a job site, shared by the new-project page and the edit dialogs. Each group is
 * one controlled value (wrapped in a react-hook-form Controller by the form that owns it) with the zod schema
 * that checks it; limits follow the backend's.
 */

type Errors<V> = { [K in keyof V]?: { message?: string } };

export const PROJECT_LIMITS = { name: 150, code: 30, clientName: 150, description: 1000 } as const;
export const SITE_LIMITS = {
  name: 150,
  description: 255,
  addressLine: 255,
  postalCode: 20,
  city: 100,
} as const;

/** Statuses a person sets in a form; ARCHIVED has its own dialog and only shows for an archived project. */
const FORM_STATUSES = ['PLANNED', 'ACTIVE', 'COMPLETED'] as const satisfies readonly ProjectStatus[];

export interface ProjectValues {
  name: string;
  code: string;
  clientName: string;
  description: string;
  status: ProjectStatus;
  startsOn?: string;
  endsOn?: string;
}

export function projectDefaults(project?: Project): ProjectValues {
  return {
    name: project?.name ?? '',
    code: project?.code ?? '',
    clientName: project?.clientName ?? '',
    description: project?.description ?? '',
    status: project?.status ?? 'ACTIVE',
    startsOn: project?.startsOn,
    endsOn: project?.endsOn,
  };
}

/** Empty text becomes absent (the API leaves optional fields out). */
export function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

export function useProjectSchema({ withCode }: { withCode: boolean }) {
  const t = useTranslations('projects.form');
  return useMemo(() => {
    const text = (max: number) => z.string().max(max, t('tooLong', { max }));
    const required = (max: number) => z.string().trim().min(1, t('required')).max(max, t('tooLong', { max }));
    return z
      .object({
        name: required(PROJECT_LIMITS.name),
        code: withCode ? required(PROJECT_LIMITS.code) : z.string(),
        clientName: text(PROJECT_LIMITS.clientName),
        description: text(PROJECT_LIMITS.description),
        status: z.enum(['PLANNED', 'ACTIVE', 'COMPLETED', 'ARCHIVED']),
        startsOn: z.string().optional(),
        endsOn: z.string().optional(),
      })
      .refine((values) => !values.startsOn || !values.endsOn || values.endsOn >= values.startsOn, {
        path: ['endsOn'],
        message: t('endsBeforeStart'),
      });
  }, [t, withCode]);
}

export function ProjectFields({
  value,
  onChange,
  errors,
  withCode,
  disabled,
}: {
  value: ProjectValues;
  onChange: (value: ProjectValues) => void;
  errors?: Errors<ProjectValues>;
  /** The reference can only be set when the project is created. */
  withCode: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations('projects');
  const set = <K extends keyof ProjectValues>(key: K, next: ProjectValues[K]) =>
    onChange({ ...value, [key]: next });
  const statuses: readonly ProjectStatus[] =
    value.status === 'ARCHIVED' ? [...FORM_STATUSES, 'ARCHIVED'] : FORM_STATUSES;
  return (
    <div className="flex flex-col gap-16">
      <div className="grid gap-16 tablet:grid-cols-2">
        <Field label={t('form.name')} required error={errors?.name?.message}>
          <Input
            value={value.name}
            maxLength={PROJECT_LIMITS.name}
            onChange={(event) => set('name', event.target.value)}
            disabled={disabled}
          />
        </Field>
        {withCode ? (
          <Field label={t('form.code')} required error={errors?.code?.message} hint={t('form.codeHint')}>
            <Input
              value={value.code}
              maxLength={PROJECT_LIMITS.code}
              onChange={(event) => set('code', event.target.value)}
              disabled={disabled}
              autoComplete="off"
            />
          </Field>
        ) : null}
        <Field label={t('form.client')} optional error={errors?.clientName?.message}>
          <Input
            value={value.clientName}
            maxLength={PROJECT_LIMITS.clientName}
            onChange={(event) => set('clientName', event.target.value)}
            disabled={disabled}
          />
        </Field>
        <Field label={t('form.status')} hint={t('form.statusHint')} error={errors?.status?.message}>
          <Select
            value={value.status}
            onValueChange={(next) => set('status', next)}
            options={statuses.map((status) => ({ value: status, label: t(`status.${status}`) }))}
            disabled={disabled}
          />
        </Field>
      </div>
      <Field
        label={t('form.description')}
        optional
        error={errors?.description?.message}
        aside={
          <span className="fga-caption text-admin-text-tertiary tabular-nums">
            {value.description.length}/{PROJECT_LIMITS.description}
          </span>
        }
      >
        <Textarea
          value={value.description}
          maxLength={PROJECT_LIMITS.description}
          onChange={(event) => set('description', event.target.value)}
          rows={3}
          disabled={disabled}
        />
      </Field>
      <div className="grid gap-16 tablet:grid-cols-2">
        <OptionalDate
          label={t('form.startsOn')}
          value={value.startsOn}
          onChange={(next) => set('startsOn', next)}
          error={errors?.startsOn?.message}
          disabled={disabled}
        />
        <OptionalDate
          label={t('form.endsOn')}
          value={value.endsOn}
          onChange={(next) => set('endsOn', next)}
          error={errors?.endsOn?.message}
          isDisabled={(day) => Boolean(value.startsOn && day < value.startsOn)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}

/** A date that may stay empty: the picker plus a Clear button while one is set. */
export function OptionalDate({
  label,
  value,
  onChange,
  error,
  hint,
  isDisabled,
  disabled,
  optional = true,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  error?: string;
  hint?: string;
  isDisabled?: (day: string) => boolean;
  disabled?: boolean;
  optional?: boolean;
}) {
  const t = useTranslations('projects.form');
  return (
    <Field label={label} optional={optional} required={!optional} error={error} hint={hint}>
      <div className="flex min-w-0 items-center gap-8">
        <DatePicker
          value={value}
          onValueChange={onChange}
          isDisabled={isDisabled}
          disabled={disabled}
          className="min-w-0 flex-1"
        />
        {optional && value ? (
          <Button variant="ghost" onClick={() => onChange(undefined)} disabled={disabled}>
            {t('clearDate')}
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

export interface JobSiteValues {
  name: string;
  description: string;
  addressLine: string;
  postalCode: string;
  city: string;
  latitude: string;
  longitude: string;
}

export function jobSiteDefaults(site?: JobSite): JobSiteValues {
  return {
    name: site?.name ?? '',
    description: site?.description ?? '',
    addressLine: site?.addressLine ?? '',
    postalCode: site?.postalCode ?? '',
    city: site?.city ?? '',
    latitude: site?.latitude === undefined ? '' : String(site.latitude),
    longitude: site?.longitude === undefined ? '' : String(site.longitude),
  };
}

/** The job site's request fields (without the project or, for updates, the version and active flag). */
export function jobSiteBody(values: JobSiteValues): Omit<CreateJobSiteInput, 'projectId'> {
  return {
    name: values.name.trim(),
    description: optionalText(values.description),
    addressLine: optionalText(values.addressLine),
    postalCode: optionalText(values.postalCode),
    city: optionalText(values.city),
    latitude: parseCoordinate(values.latitude),
    longitude: parseCoordinate(values.longitude),
  };
}

export function useJobSiteSchema() {
  const t = useTranslations('projects.form');
  return useMemo(() => {
    const text = (max: number) => z.string().max(max, t('tooLong', { max }));
    const coordinate = (limit: number) =>
      z.string().refine(
        (value) => {
          if (value.trim() === '') return true;
          const number = parseCoordinate(value);
          return number !== undefined && Math.abs(number) <= limit;
        },
        { message: t('coordinateInvalid', { limit }) },
      );
    return z
      .object({
        name: z
          .string()
          .trim()
          .min(1, t('required'))
          .max(SITE_LIMITS.name, t('tooLong', { max: SITE_LIMITS.name })),
        description: text(SITE_LIMITS.description),
        addressLine: text(SITE_LIMITS.addressLine),
        postalCode: text(SITE_LIMITS.postalCode),
        city: text(SITE_LIMITS.city),
        latitude: coordinate(90),
        longitude: coordinate(180),
      })
      .refine((values) => (values.latitude.trim() === '') === (values.longitude.trim() === ''), {
        path: ['longitude'],
        message: t('coordinatesTogether'),
      });
  }, [t]);
}

export function JobSiteFields({
  value,
  onChange,
  errors,
  disabled,
  autoFocus,
}: {
  value: JobSiteValues;
  onChange: (value: JobSiteValues) => void;
  errors?: Errors<JobSiteValues>;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const t = useTranslations('projects.siteForm');
  const set = (key: keyof JobSiteValues, next: string) => onChange({ ...value, [key]: next });
  return (
    <div className="flex flex-col gap-16">
      <div className="grid gap-16 tablet:grid-cols-2">
        <Field label={t('name')} required error={errors?.name?.message} hint={t('nameHint')}>
          <Input
            value={value.name}
            maxLength={SITE_LIMITS.name}
            onChange={(event) => set('name', event.target.value)}
            disabled={disabled}
            autoFocus={autoFocus}
          />
        </Field>
        <Field
          label={t('description')}
          optional
          error={errors?.description?.message}
          hint={t('descriptionHint')}
        >
          <Input
            value={value.description}
            maxLength={SITE_LIMITS.description}
            onChange={(event) => set('description', event.target.value)}
            disabled={disabled}
          />
        </Field>
      </div>
      <Field label={t('addressLine')} optional error={errors?.addressLine?.message}>
        <Input
          value={value.addressLine}
          maxLength={SITE_LIMITS.addressLine}
          onChange={(event) => set('addressLine', event.target.value)}
          disabled={disabled}
          autoComplete="off"
        />
      </Field>
      <div className="grid gap-16 tablet:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
        <Field label={t('postalCode')} optional error={errors?.postalCode?.message}>
          <Input
            value={value.postalCode}
            maxLength={SITE_LIMITS.postalCode}
            onChange={(event) => set('postalCode', event.target.value)}
            disabled={disabled}
            autoComplete="off"
          />
        </Field>
        <Field label={t('city')} optional error={errors?.city?.message}>
          <Input
            value={value.city}
            maxLength={SITE_LIMITS.city}
            onChange={(event) => set('city', event.target.value)}
            disabled={disabled}
            autoComplete="off"
          />
        </Field>
      </div>
      <fieldset className="flex min-w-0 flex-col gap-8">
        <legend className="mb-8 fg-label-caption text-text-primary">
          {t('position')} <span className="font-normal text-admin-text-tertiary">({t('optional')})</span>
        </legend>
        <div className="grid gap-16 tablet:grid-cols-2">
          <Field label={t('latitude')} error={errors?.latitude?.message}>
            <Input
              inputMode="decimal"
              value={value.latitude}
              onChange={(event) => set('latitude', event.target.value)}
              placeholder={t('latitudeExample')}
              disabled={disabled}
              className="tabular-nums"
            />
          </Field>
          <Field label={t('longitude')} error={errors?.longitude?.message}>
            <Input
              inputMode="decimal"
              value={value.longitude}
              onChange={(event) => set('longitude', event.target.value)}
              placeholder={t('longitudeExample')}
              disabled={disabled}
              className="tabular-nums"
            />
          </Field>
        </div>
        <p className="fga-caption text-admin-text-tertiary">{t('positionHint')}</p>
      </fieldset>
    </div>
  );
}
