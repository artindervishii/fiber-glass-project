'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Skeleton } from '@/components/feedback/Skeleton';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Select } from '@/components/form/Select';
import { useCan } from '@/lib/auth/AccessProvider';
import { type CompanySettings, type SecurityPolicy, useMyMfaStatus } from './api';
import { wholeNumber } from './fields';
import { CompanySettingsLoader } from './SettingsLoader';
import { RowText, SaveBar, SettingRow, SettingsCard, SettingsSectionHeader, UnitInput } from './SettingsUi';
import { OwnTwoStepDialog, ResetTwoStepDialog } from './TwoStepDialogs';
import { PasswordCard } from './PasswordCard';
import { SessionsCard } from './SessionsCard';
import { usePolicyForm } from './usePolicyForm';
import { useRangeMessages } from './useRangeMessages';

type MfaRequirement = SecurityPolicy['mfaRequirement'];
const REQUIREMENTS: readonly MfaRequirement[] = ['OFF', 'PRIVILEGED', 'ALL_DASHBOARD_USERS'];

interface SecurityValues {
  security: {
    mfaRequirement: MfaRequirement;
    passwordMinLength: string;
    webIdleTimeoutMinutes: string;
    lockoutAttempts: string;
    lockoutMinutes: string;
    temporaryPasswordHours: string;
    invitationValidityHours: string;
  };
}

const FIELDS = [
  'security.mfaRequirement',
  'security.passwordMinLength',
  'security.webIdleTimeoutMinutes',
  'security.lockoutAttempts',
  'security.lockoutMinutes',
  'security.temporaryPasswordHours',
  'security.invitationValidityHours',
] as const;

/** Text for a stored number; an absent one (not yet set) leaves the field empty for the admin to fill. */
function text(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}

function toValues(settings: CompanySettings): SecurityValues {
  const s = settings.security;
  return {
    security: {
      mfaRequirement: s.mfaRequirement,
      passwordMinLength: text(s.passwordMinLength),
      webIdleTimeoutMinutes: text(s.webIdleTimeoutMinutes),
      lockoutAttempts: text(s.lockoutAttempts),
      lockoutMinutes: text(s.lockoutMinutes),
      temporaryPasswordHours: text(s.temporaryPasswordHours),
      invitationValidityHours: text(s.invitationValidityHours),
    },
  };
}

function toChanges(values: { security: Required<SecurityPolicy> }) {
  return { security: values.security };
}

/**
 * Settings · Security and account: sign-in rules, two-step verification and its resets, and for every account its
 * own password, two-step sign-in and sessions.
 */
export function SecuritySection() {
  const t = useTranslations('settings.security');
  const can = useCan();
  const header = <SettingsSectionHeader title={t('title')} description={t('description')} />;
  if (!can('settings.manage')) {
    return (
      <div className="flex flex-col gap-16">
        {/* Without the company sign-in rules, the section is only about the own account. */}
        <SettingsSectionHeader title={t('title')} description={t('descriptionOwn')} />
        <PasswordCard />
        <TwoStepCard />
        <SessionsCard />
      </div>
    );
  }
  return (
    <CompanySettingsLoader header={header}>
      {(settings) => <SecurityForm settings={settings} />}
    </CompanySettingsLoader>
  );
}

function SecurityForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations('settings.security');
  const tUnits = useTranslations('settings.units');
  const range = useRangeMessages();
  const lockoutMinutesId = useId();
  const schema = useMemo(
    () =>
      z.object({
        security: z.object({
          mfaRequirement: z.enum(REQUIREMENTS),
          passwordMinLength: wholeNumber(range, 8, 128),
          webIdleTimeoutMinutes: wholeNumber(range, 15, 720),
          lockoutAttempts: wholeNumber(range, 3, 20),
          lockoutMinutes: wholeNumber(range, 1, 1440),
          temporaryPasswordHours: wholeNumber(range, 1, 720),
          invitationValidityHours: wholeNumber(range, 1, 720),
        }),
      }),
    [range],
  );
  const { form, onSubmit, status, saving, discard, conflict } = usePolicyForm({
    settings,
    schema,
    toValues,
    toChanges,
    fields: FIELDS,
  });
  const errors = form.formState.errors.security;

  return (
    <>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-16">
        <SettingsSectionHeader title={t('title')} description={t('description')} status={status} />
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
          <SettingsCard title={t('signIn.title')}>
            <SettingRow
              label={t('signIn.passwordMinLength')}
              hint={t('signIn.passwordMinLengthHint')}
              error={errors?.passwordMinLength?.message}
            >
              <UnitInput
                {...form.register('security.passwordMinLength')}
                unit={tUnits('characters')}
                className="w-setting-number-wide"
              />
            </SettingRow>
            <SettingRow
              label={t('signIn.idleTimeout')}
              hint={t('signIn.idleTimeoutHint')}
              error={errors?.webIdleTimeoutMinutes?.message}
            >
              <UnitInput {...form.register('security.webIdleTimeoutMinutes')} unit={tUnits('minutes')} />
            </SettingRow>
            <SettingRow
              label={t('signIn.lockout')}
              hint={t('signIn.lockoutHint')}
              error={errors?.lockoutAttempts?.message ?? errors?.lockoutMinutes?.message}
            >
              <UnitInput
                {...form.register('security.lockoutAttempts')}
                unit={tUnits('attempts')}
                className="w-setting-number-wide"
              />
              <RowText>{t('signIn.lockFor')}</RowText>
              <UnitInput
                {...form.register('security.lockoutMinutes')}
                id={lockoutMinutesId}
                unit={tUnits('minutes')}
                aria-label={`${t('signIn.lockout')} · ${t('signIn.lockFor')}`}
              />
            </SettingRow>
          </SettingsCard>
          <SettingsCard title={t('onboarding.title')}>
            <SettingRow
              label={t('onboarding.temporaryPassword')}
              hint={t('onboarding.temporaryPasswordHint')}
              error={errors?.temporaryPasswordHours?.message}
            >
              <UnitInput {...form.register('security.temporaryPasswordHours')} unit={tUnits('hours')} />
            </SettingRow>
            <SettingRow
              label={t('onboarding.invitation')}
              hint={t('onboarding.invitationHint')}
              error={errors?.invitationValidityHours?.message}
            >
              <UnitInput {...form.register('security.invitationValidityHours')} unit={tUnits('hours')} />
            </SettingRow>
          </SettingsCard>
          <TwoStepCard
            requirementRow={
              <SettingRow label={t('twoStep.requirement')} hint={t('twoStep.requirementHint')}>
                <Controller
                  control={form.control}
                  name="security.mfaRequirement"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      options={REQUIREMENTS.map((value) => ({ value, label: t(`twoStep.${value}`) }))}
                      className="w-setting-control"
                    />
                  )}
                />
              </SettingRow>
            }
          />
        </fieldset>
        <SaveBar visible={form.formState.isDirty} saving={saving} onDiscard={discard} />
      </form>
      <PasswordCard />
      <SessionsCard />
      <RecordChangedDialog {...conflict} />
    </>
  );
}

/** Two-step verification: the company requirement (when editable), the method, the own account and resets. */
function TwoStepCard({ requirementRow }: { requirementRow?: ReactNode }) {
  const t = useTranslations('settings.security.twoStep');
  const format = useFormatter();
  const can = useCan();
  const status = useMyMfaStatus();
  const [manageOpen, setManageOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const ownHint = status.isPending ? (
    <Skeleton className="h-12 w-1/2" />
  ) : status.isError ? (
    t('ownLoadFailed')
  ) : status.data.enabled ? (
    t('ownOn', {
      date: status.data.enabledAt
        ? format.dateTime(new Date(status.data.enabledAt), { dateStyle: 'medium' })
        : '—',
      count: status.data.recoveryCodesRemaining,
    })
  ) : status.data.required ? (
    t('ownOffRequired')
  ) : (
    t('ownOff')
  );

  return (
    <SettingsCard title={t('title')}>
      {requirementRow}
      <SettingRow label={t('method')} hint={t('methodHint')}>
        <span className="fga-body-default text-admin-text-secondary">{t('methodValue')}</span>
      </SettingRow>
      <SettingRow label={t('own')} hint={ownHint}>
        <Button disabled={!status.data} onClick={() => setManageOpen(true)}>
          {status.data?.enabled === false ? t('setUp') : t('manage')}
        </Button>
      </SettingRow>
      {can('employees.manage') ? (
        <SettingRow label={t('reset')} hint={t('resetHint')}>
          <Button onClick={() => setResetOpen(true)}>{t('resetButton')}</Button>
        </SettingRow>
      ) : null}
      {status.data ? (
        <OwnTwoStepDialog open={manageOpen} onOpenChange={setManageOpen} status={status.data} />
      ) : null}
      <ResetTwoStepDialog open={resetOpen} onOpenChange={setResetOpen} />
    </SettingsCard>
  );
}
