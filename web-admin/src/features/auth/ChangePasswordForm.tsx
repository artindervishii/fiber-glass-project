'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Field } from '@/components/form/Field';
import { PasswordInput } from '@/components/form/Input';
import { useSignOut } from '@/features/shell/useSignOut';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { AuthCard, AuthHeading, authLinkClasses } from './AuthCard';
import { postAuthRoute } from './api';
import { useContinueToNext } from './afterSignIn';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';

/** The backend's rule for new passwords (ChangePasswordRequest): 8 to 128 characters, not the current one. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

function changePasswordSchema(m: {
  required: string;
  tooShort: string;
  tooLong: string;
  same: string;
  mismatch: string;
}) {
  return z
    .object({
      currentPassword: z.string().min(1, m.required).max(PASSWORD_MAX, m.tooLong),
      newPassword: z.string().min(PASSWORD_MIN, m.tooShort).max(PASSWORD_MAX, m.tooLong),
      repeatPassword: z.string().min(1, m.required),
    })
    .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: m.same })
    .refine((v) => v.repeatPassword === v.newPassword, { path: ['repeatPassword'], message: m.mismatch });
}

type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>;

/**
 * "Choose a new password" after an administrator reset the password (not drawn; built from the sign-in card).
 * The backend keeps the current session, which is then refreshed without the restriction.
 */
export function ChangePasswordForm({ next }: { next?: string }) {
  const t = useTranslations('auth.changePassword');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const continueToNext = useContinueToNext(next);
  const { signOut, pending: signingOut } = useSignOut();
  const [notice, setNotice] = useState<AuthNotice | null>(null);

  const schema = useMemo(
    () =>
      changePasswordSchema({
        required: fieldMessage('REQUIRED'),
        tooShort: t('tooShort', { min: PASSWORD_MIN }),
        tooLong: fieldMessage('TOO_LONG'),
        same: t('same'),
        mismatch: t('mismatch'),
      }),
    [t, fieldMessage],
  );
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });
  const { errors } = form.formState;

  const change = useMutation({
    mutationFn: async (values: ChangePasswordValues) => {
      await unwrap(
        api.POST('/api/v1/auth/password', {
          body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
        }),
      );
      await postAuthRoute<undefined>('/api/auth/session/refresh');
    },
    onSuccess: continueToNext,
    onError: (thrown) => {
      const error = ApiError.fromThrown(thrown);
      if (error.code === 'VALIDATION_FAILED' && error.fieldErrors.length > 0) {
        for (const fieldError of error.fieldErrors) {
          if (fieldError.field === 'currentPassword') {
            form.setError('currentPassword', {
              type: 'server',
              message: fieldError.code === 'INVALID' ? t('currentWrong') : fieldMessage(fieldError.code),
            });
          } else if (fieldError.field === 'newPassword') {
            form.setError('newPassword', {
              type: 'server',
              message: fieldError.code === 'NOT_ALLOWED' ? t('notAllowed') : fieldMessage(fieldError.code),
            });
          }
        }
        setNotice(null);
        return;
      }
      setNotice({
        tone: 'danger',
        title: t('failedTitle'),
        body: errorMessage(error),
        reference: error.reference,
      });
    },
  });

  return (
    <AuthCard>
      <AuthHeading icon={<KeyRound strokeWidth={1.75} />} title={t('title')} subtitle={t('subtitle')} />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setNotice(null);
          change.mutate(values);
        })}
        className="flex flex-col gap-20"
      >
        <fieldset disabled={change.isPending} className="flex min-w-0 flex-col gap-20">
          <Field label={t('current')} hint={t('currentHint')} error={errors.currentPassword?.message}>
            <PasswordInput {...form.register('currentPassword')} autoComplete="current-password" autoFocus />
          </Field>
          <Field
            label={t('new')}
            hint={t('newHint', { min: PASSWORD_MIN })}
            error={errors.newPassword?.message}
          >
            <PasswordInput {...form.register('newPassword')} autoComplete="new-password" />
          </Field>
          <Field label={t('repeat')} error={errors.repeatPassword?.message}>
            <PasswordInput {...form.register('repeatPassword')} autoComplete="new-password" />
          </Field>
        </fieldset>
        <Button
          type="submit"
          variant="primary"
          size="large"
          fullWidth
          loading={change.isPending}
          className="fg-body-small"
        >
          {change.isPending ? t('submitting') : t('submit')}
        </Button>
      </form>
      <div className="flex justify-end">
        <button
          type="button"
          className={authLinkClasses}
          disabled={signingOut}
          onClick={() => void signOut()}
        >
          {t('signOut')}
        </button>
      </div>
    </AuthCard>
  );
}
