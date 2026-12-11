'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { Checkbox, RadioGroup } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select } from '@/components/form/Select';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { PageCrumbs, PermissionDenied } from '@/features/shell';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { ApiError, type FieldErrorCode } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { useTeamOptions } from '../teams/api';
import { hoursMinutes, useDayFormat } from '../working-hours/format';
import { type EmployeeCreated, useCreateEmployee, useRoles, useWorkSchedules } from './api';
import { policyLimits, usePasswordPolicy, usePasswordText } from '@/features/auth/passwordPolicy';
import { TemporaryPasswordChoice } from './AccountSetup';
import {
  addEmployeeSchema,
  createBody,
  EMPLOYEE_FORM_FIELDS,
  EMPTY_EMPLOYEE_FORM,
  type EmployeeFormValues,
  LANGUAGES,
  onboardingOf,
  setsOwnPassword,
} from './employeeForm';
import { EmployeeCreatedView } from './EmployeeCreatedView';
import { useRoleDescription, useRoleName } from './useEmployeeText';

const NONE = '__none';

/** Add employee (04): profile, contact, employment and access, then an invitation email or a one-time password. */
export function AddEmployee() {
  const t = useTranslations('employees');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const [created, setCreated] = useState<EmployeeCreated>();
  const crumbs = <PageCrumbs crumbs={[{ label: t('add') }]} />;
  if (!can('employees.manage')) {
    return (
      <PageBody>
        {crumbs}
        <PermissionDenied area={tNav('employees')}>{t('new.denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (created) {
    return (
      <PageBody width="readable">
        {crumbs}
        <EmployeeCreatedView created={created} onAddAnother={() => setCreated(undefined)} />
      </PageBody>
    );
  }
  return (
    <>
      {crumbs}
      <EmployeeForm onCreated={setCreated} />
    </>
  );
}

function EmployeeForm({ onCreated }: { onCreated: (created: EmployeeCreated) => void }) {
  const t = useTranslations('employees.new');
  const tEmployees = useTranslations('employees');
  const tNav = useTranslations('shell.nav');
  const tLanguages = useTranslations('shell.languages');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const roleName = useRoleName();
  const roleDescription = useRoleDescription();
  const day = useDayFormat();
  const create = useCreateEmployee();
  const teams = useTeamOptions();
  const schedules = useWorkSchedules();
  const roles = useRoles();
  const policy = usePasswordPolicy();
  const limits = useMemo(() => policyLimits(policy.data), [policy.data]);
  const password = usePasswordText(limits);
  const [failure, setFailure] = useState<unknown>();

  const schema = useMemo(() => addEmployeeSchema(limits), [limits]);
  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_EMPLOYEE_FORM,
    mode: 'onTouched',
  });
  const { register, control, handleSubmit, setError, clearErrors, formState } = form;
  const values = useWatch({ control });
  const hasEmail = Boolean(values.email?.trim());
  const invite =
    onboardingOf({ email: values.email ?? '', onboarding: values.onboarding ?? 'INVITATION' }) ===
    'INVITATION';
  const ownPassword = setsOwnPassword({
    email: values.email ?? '',
    onboarding: values.onboarding ?? 'INVITATION',
    passwordMode: values.passwordMode ?? 'GENERATE',
  });

  const message = (field: keyof EmployeeFormValues) => {
    const error = formState.errors[field];
    if (!error) return undefined;
    if (error.type === 'server') return error.message;
    if ((field === 'employeeNumber' || field === 'email') && error.message === 'NOT_ALLOWED') {
      return t(`taken.${field}`);
    }
    const code = (error.message as FieldErrorCode | undefined) ?? undefined;
    if (field === 'temporaryPassword' && code) return password.forCode(code);
    return fieldMessage(code);
  };

  const submit = handleSubmit((form) => {
    setFailure(undefined);
    create.mutate(createBody(form), {
      onSuccess: (created) => {
        // The answer may hold the generated password: keep it only in the next view's state.
        create.reset();
        onCreated(created);
      },
      onError: (error) => {
        const fieldError = (field: string, code?: FieldErrorCode) =>
          error instanceof ApiError
            ? error.fieldErrors.find((f) => f.field === field && (code === undefined || f.code === code))
            : undefined;
        // A taken employee number or email (CONFLICT, or VALIDATION_FAILED) lands on its field.
        const takenNumber = Boolean(fieldError('employeeNumber', 'NOT_ALLOWED'));
        const takenEmail = Boolean(fieldError('email', 'NOT_ALLOWED'));
        if (takenNumber) setError('employeeNumber', { type: 'server', message: t('taken.employeeNumber') });
        if (takenEmail) setError('email', { type: 'server', message: t('taken.email') });
        const passwordError = fieldError('temporaryPassword');
        if (passwordError) {
          setError('temporaryPassword', { type: 'server', message: password.forCode(passwordError.code) });
        }
        const matched =
          takenNumber ||
          takenEmail ||
          Boolean(passwordError) ||
          applyFieldErrors(error, setError, fieldMessage, EMPLOYEE_FORM_FIELDS);
        if (!matched) setFailure(error);
      },
    });
  });

  const schedule = schedules.data?.find((s) => s.id === values.workScheduleId);
  const team = teams.data?.find((s) => s.id === values.teamId);
  const name = [values.firstName, values.lastName].filter(Boolean).join(' ').trim();

  return (
    <PageBody>
      <form onSubmit={submit} noValidate className="flex flex-col gap-16 tablet:gap-24">
        <PageHeader
          breadcrumbs={[{ label: tNav('employees'), href: '/employees' }, { label: tEmployees('add') }]}
          title={tEmployees('add')}
          description={t('description')}
        />
        {failure ? (
          <Banner tone="danger" title={t('failed')}>
            {errorMessage(failure)}
          </Banner>
        ) : null}
        <div className="grid items-start gap-16 desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)] desktop:gap-24">
          <div className="flex min-w-0 flex-col gap-16">
            <FormSection title={t('personal')} description={t('personalHint')}>
              <div className="grid gap-field-gap tablet:grid-cols-2">
                <Field label={t('firstName')} required error={message('firstName')}>
                  <Input autoComplete="off" {...register('firstName')} />
                </Field>
                <Field label={t('lastName')} required error={message('lastName')}>
                  <Input autoComplete="off" {...register('lastName')} />
                </Field>
                <Field label={t('language')} hint={t('languageHint')} error={message('language')}>
                  <Controller
                    control={control}
                    name="language"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? NONE}
                        onValueChange={(value) => field.onChange(value === NONE ? undefined : value)}
                        options={[
                          { value: NONE, label: t('companyDefault') },
                          ...LANGUAGES.map((code) => ({ value: code, label: tLanguages(code) })),
                        ]}
                      />
                    )}
                  />
                </Field>
              </div>
            </FormSection>

            <FormSection title={t('contact')} description={t('contactHint')}>
              <div className="grid gap-field-gap tablet:grid-cols-2">
                <Field label={t('email')} optional hint={t('emailHint')} error={message('email')}>
                  <Input type="email" autoComplete="off" {...register('email')} />
                </Field>
                <Field label={t('phone')} optional error={message('phone')}>
                  <Input type="tel" autoComplete="off" {...register('phone')} />
                </Field>
              </div>
            </FormSection>

            <FormSection title={t('employment')} description={t('employmentHint')}>
              <div className="grid gap-field-gap tablet:grid-cols-2">
                <Field
                  label={t('employeeNumber')}
                  required
                  hint={t('employeeNumberHint')}
                  error={message('employeeNumber')}
                >
                  <Input autoComplete="off" {...register('employeeNumber')} />
                </Field>
                <Field label={t('jobTitle')} optional error={message('jobTitle')}>
                  <Input autoComplete="off" {...register('jobTitle')} />
                </Field>
                <Field label={t('team')} optional error={message('teamId')}>
                  <Controller
                    control={control}
                    name="teamId"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? NONE}
                        onValueChange={(value) => field.onChange(value === NONE ? undefined : value)}
                        disabled={teams.isPending}
                        options={[
                          { value: NONE, label: t('noTeam') },
                          ...(teams.data ?? []).map((option) => ({ value: option.id, label: option.name })),
                        ]}
                      />
                    )}
                  />
                </Field>
                <Field label={t('startDate')} optional error={message('hiredOn')}>
                  <Controller
                    control={control}
                    name="hiredOn"
                    render={({ field }) => <DatePicker value={field.value} onValueChange={field.onChange} />}
                  />
                </Field>
                <Field
                  label={t('schedule')}
                  hint={t('scheduleHint')}
                  error={message('workScheduleId')}
                  className="tablet:col-span-2"
                >
                  <Controller
                    control={control}
                    name="workScheduleId"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? NONE}
                        onValueChange={(value) => field.onChange(value === NONE ? undefined : value)}
                        disabled={schedules.isPending}
                        options={[
                          { value: NONE, label: t('companyDefaultSchedule') },
                          ...(schedules.data ?? [])
                            .filter((option) => option.active)
                            .map((option) => ({
                              value: option.id,
                              label: t('scheduleOption', {
                                name: option.name,
                                hours: hoursMinutes(option.weeklyMinutes),
                              }),
                            })),
                        ]}
                      />
                    )}
                  />
                </Field>
                {teams.isError || schedules.isError ? (
                  <Banner tone="warning" title={t('optionsFailed')} className="tablet:col-span-2">
                    {errorMessage(teams.error ?? schedules.error)}
                  </Banner>
                ) : null}
              </div>
            </FormSection>

            <FormSection title={t('access')} description={t('accessHint')}>
              <div className="flex flex-col gap-24">
                <fieldset className="flex flex-col gap-8">
                  <legend className="mb-8 fg-label-caption text-text-primary">{t('roles')}</legend>
                  {roles.isError ? (
                    <Banner tone="warning" title={t('rolesFailed')}>
                      {errorMessage(roles.error)}
                    </Banner>
                  ) : (
                    <Controller
                      control={control}
                      name="roles"
                      render={({ field }) => (
                        <div className="grid gap-8 tablet:grid-cols-2">
                          {(roles.data ?? []).map((role) => (
                            <Checkbox
                              key={role.code}
                              label={
                                <span className="flex flex-col">
                                  <span>{roleName(role)}</span>
                                  {roleDescription(role) ? (
                                    <span className="fga-caption text-admin-text-tertiary">
                                      {roleDescription(role)}
                                    </span>
                                  ) : null}
                                </span>
                              }
                              checked={field.value.includes(role.code)}
                              onCheckedChange={(checked) =>
                                field.onChange(
                                  checked
                                    ? [...field.value, role.code]
                                    : field.value.filter((code) => code !== role.code),
                                )
                              }
                            />
                          ))}
                        </div>
                      )}
                    />
                  )}
                  <p className="fga-caption text-admin-text-tertiary">{t('rolesHint')}</p>
                </fieldset>
                <fieldset className="flex flex-col gap-8">
                  <legend className="mb-8 fg-label-caption text-text-primary">{t('onboarding')}</legend>
                  <Controller
                    control={control}
                    name="onboarding"
                    render={({ field }) => (
                      <RadioGroup
                        value={hasEmail ? field.value : 'ONE_TIME_PASSWORD'}
                        onValueChange={(next) => {
                          field.onChange(next);
                          clearErrors('temporaryPassword');
                        }}
                        options={[
                          {
                            value: 'INVITATION',
                            label: t('onboardingInvite'),
                            description: hasEmail ? t('onboardingInviteHint') : t('onboardingInviteNoEmail'),
                            disabled: !hasEmail,
                          },
                          {
                            value: 'ONE_TIME_PASSWORD',
                            label: t('onboardingPassword'),
                            description: t('onboardingPasswordHint'),
                          },
                        ]}
                      />
                    )}
                  />
                  {invite ? null : (
                    <div className="mt-4 ml-8 border-l border-admin-border-default py-4 pl-16">
                      <Controller
                        control={control}
                        name="passwordMode"
                        render={({ field: mode }) => (
                          <Controller
                            control={control}
                            name="temporaryPassword"
                            render={({ field: chosen }) => (
                              <TemporaryPasswordChoice
                                mode={mode.value}
                                onModeChange={(next) => {
                                  mode.onChange(next);
                                  clearErrors('temporaryPassword');
                                }}
                                password={chosen.value}
                                onPasswordChange={chosen.onChange}
                                hint={password.hint}
                                error={message('temporaryPassword')}
                              />
                            )}
                          />
                        )}
                      />
                    </div>
                  )}
                </fieldset>
              </div>
            </FormSection>
          </div>

          <aside
            className="flex min-w-0 flex-col gap-16 desktop:sticky desktop:top-72"
            aria-label={t('summary')}
          >
            <Card title={t('summary')}>
              <div className="flex flex-col gap-16">
                <div className="flex items-center gap-12">
                  <Avatar name={name || '?'} size="medium" />
                  <div className="min-w-0">
                    <p className="truncate fga-body-strong text-text-primary">{name || t('newEmployee')}</p>
                    <p className="truncate fga-caption text-admin-text-tertiary">
                      {[values.employeeNumber, values.jobTitle].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                </div>
                <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-16 gap-y-8 fga-body-default">
                  <dt className="text-admin-text-tertiary">{t('team')}</dt>
                  <dd className="truncate text-text-primary">{team?.name ?? t('noTeam')}</dd>
                  <dt className="text-admin-text-tertiary">{t('starts')}</dt>
                  <dd className="text-text-primary">{values.hiredOn ? day.medium(values.hiredOn) : '—'}</dd>
                  <dt className="text-admin-text-tertiary">{t('schedule')}</dt>
                  <dd className="truncate text-text-primary">
                    {schedule
                      ? t('scheduleOption', {
                          name: schedule.name,
                          hours: hoursMinutes(schedule.weeklyMinutes),
                        })
                      : t('companyDefaultSchedule')}
                  </dd>
                  <dt className="text-admin-text-tertiary">{t('language')}</dt>
                  <dd className="text-text-primary">
                    {values.language ? tLanguages(values.language) : t('companyDefault')}
                  </dd>
                </dl>
              </div>
            </Card>
            <Card title={t('next')}>
              <ol className="flex flex-col gap-12">
                {(invite
                  ? (['invite1', 'invite2', 'invite3'] as const)
                  : ownPassword
                    ? (['passwordOwn1', 'password2', 'password3'] as const)
                    : (['password1', 'password2', 'password3'] as const)
                ).map((step, index) => (
                  <li key={step} className="flex gap-12">
                    <span
                      aria-hidden
                      className="flex size-20 shrink-0 items-center justify-center rounded-full bg-surface-sunken fga-label text-admin-text-secondary"
                    >
                      {index + 1}
                    </span>
                    <span className="fga-body-default text-admin-text-secondary">
                      {t(`steps.${step}`, {
                        name: values.firstName?.trim() || t('theEmployee'),
                        // Mid-sentence the placeholder needs its own grammar, so those steps choose a wording.
                        named: values.firstName?.trim() ? 'yes' : 'no',
                        email: values.email?.trim() ?? '',
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
            {/* The actions end the summary: in view while the long form scrolls (sticky from 1280 px), and after
                the form below that. */}
            <div className="flex flex-wrap items-center justify-end gap-8">
              <Button asChild size="large">
                <Link href="/employees">{t('cancel')}</Link>
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="large"
                loading={create.isPending}
                icon={invite ? <Mail strokeWidth={1.75} /> : <UserPlus strokeWidth={1.75} />}
              >
                {invite ? t('submitInvite') : t('submitPassword')}
              </Button>
            </div>
          </aside>
        </div>
      </form>
    </PageBody>
  );
}

/** A form section: title and one line on the left (from 1024 px), fields on the right, in one card. */
function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="grid gap-16 laptop:grid-cols-[var(--container-settings-nav)_minmax(0,1fr)] laptop:gap-24">
        <div className="flex flex-col gap-4">
          <h2 className="fga-heading-card text-text-primary">{title}</h2>
          <p className="fga-caption text-admin-text-tertiary">{description}</p>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </Card>
  );
}
