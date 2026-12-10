'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/button/Button';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { PasswordInput } from '@/components/form/Input';
import { Dialog } from '@/components/overlay/Dialog';
import { changePasswordSchema, type ChangePasswordValues } from '@/features/auth/ChangePasswordForm';
import { NoticeBanner } from '@/features/auth/NoticeBanner';
import { policyLimits, usePasswordPolicy, usePasswordText } from '@/features/auth/passwordPolicy';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { settingsKeys } from './api';
import { SettingRow, SettingsCard } from './SettingsUi';

/** Security and account · Password: every account changes its own password here (the forced change has its own page). */
export function PasswordCard() {
  const t = useTranslations('settings.security.password');
  const [open, setOpen] = useState(false);
  return (
    <SettingsCard title={t('title')}>
      <SettingRow label={t('label')} hint={t('hint')}>
        <Button onClick={() => setOpen(true)}>{t('change')}</Button>
      </SettingRow>
      {/* Mounted only while open, so the fields start empty every time. */}
      {open ? <ChangePasswordDialog onClose={() => setOpen(false)} /> : null}
    </SettingsCard>
  );
}

/**
 * The current password, a new one under the company's password policy, and the repeat. The backend keeps this
 * session and signs out every other one, so the sessions list is reloaded afterwards.
 */
function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('settings.security.password');
  const tForm = useTranslations('auth.changePassword');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const queryClient = useQueryClient();
  const formId = useId();
  const [failure, setFailure] = useState<ApiError>();
  const policy = usePasswordPolicy();
  const limits = useMemo(() => policyLimits(policy.data), [policy.data]);
  const password = usePasswordText(limits);

  const schema = useMemo(
    () =>
      changePasswordSchema(limits, {
        ...password.schemaMessages,
        currentTooLong: fieldMessage('TOO_LONG'),
        same: tForm('same'),
        mismatch: tForm('mismatch'),
      }),
    [fieldMessage, limits, password.schemaMessages, tForm],
  );
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });
  const { errors } = form.formState;

  const change = useMutation({
    mutationFn: (values: ChangePasswordValues) =>
      unwrap(
        api.POST('/api/v1/auth/password', {
          body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.sessions });
      notify.success(t('done'));
      onClose();
    },
    onError: (thrown) => {
      const error = ApiError.fromThrown(thrown);
      if (error.code === 'VALIDATION_FAILED' && error.fieldErrors.length > 0) {
        for (const fieldError of error.fieldErrors) {
          if (fieldError.field === 'currentPassword') {
            form.setError('currentPassword', {
              type: 'server',
              message: fieldError.code === 'INVALID' ? tForm('currentWrong') : fieldMessage(fieldError.code),
            });
          } else if (fieldError.field === 'newPassword') {
            form.setError('newPassword', {
              type: 'server',
              message: password.forCode(fieldError.code, tForm('notAllowed')),
            });
          }
        }
        setFailure(undefined);
        return;
      }
      setFailure(error);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<KeyRound strokeWidth={1.75} />}
      title={t('dialogTitle')}
      subtitle={t('hint')}
      busy={change.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={change.isPending}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={change.isPending}>
            {t('submit')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setFailure(undefined);
          change.mutate(values);
        })}
        className="flex flex-col gap-16"
      >
        {failure ? (
          <NoticeBanner
            notice={{
              tone: 'danger',
              title: tForm('failedTitle'),
              body: errorMessage(failure),
              reference: failure.reference,
            }}
          />
        ) : null}
        <fieldset disabled={change.isPending} className="flex min-w-0 flex-col gap-16">
          <Field label={tForm('current')} error={errors.currentPassword?.message}>
            <PasswordInput {...form.register('currentPassword')} autoComplete="current-password" autoFocus />
          </Field>
          <Field label={tForm('new')} hint={password.hint} error={errors.newPassword?.message}>
            <PasswordInput {...form.register('newPassword')} autoComplete="new-password" />
          </Field>
          <Field label={tForm('repeat')} error={errors.repeatPassword?.message}>
            <PasswordInput {...form.register('repeatPassword')} autoComplete="new-password" />
          </Field>
        </fieldset>
      </form>
    </Dialog>
  );
}
