import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { toApiError, type ApiError } from '@/api';
import { haptics } from '@/components';

import { requestPasswordReset } from './passwordApi';
import { isValidLogin, type LoginFieldError } from './useLoginForm';

export const forgotPasswordSchema = z.object({
  login: z.string().trim().min(1, 'loginRequired').refine(isValidLogin, 'loginInvalid'),
});

type Values = z.infer<typeof forgotPasswordSchema>;
export type ForgotFieldError = Extract<LoginFieldError, 'loginRequired' | 'loginInvalid'>;

/**
 * "Forgot password?" on the sign-in screen: one field (employee ID or email). Every accepted request ends in
 * the same "if an account exists…" step, so the app never tells whether an account or an email exists.
 */
export function useForgotPassword() {
  const [stage, setStage] = useState<'form' | 'sent'>('form');
  const [serverError, setServerError] = useState<ApiError | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    defaultValues: { login: '' },
  });
  const { reset } = form;

  /** Starts over (each time the sheet opens), prefilled with what the sign-in field holds. */
  const start = useCallback(
    (login: string) => {
      reset({ login });
      setServerError(null);
      setStage('form');
    },
    [reset],
  );

  const submit = form.handleSubmit(
    async ({ login }) => {
      setServerError(null);
      try {
        await requestPasswordReset(login);
        setStage('sent');
        haptics.success();
      } catch (error) {
        setServerError(toApiError(error));
        haptics.warning();
      }
    },
    () => haptics.warning(),
  );

  return {
    control: form.control,
    errors: form.formState.errors,
    submitting: form.formState.isSubmitting,
    stage,
    serverError,
    clearServerError: () => setServerError(null),
    start,
    submit,
  };
}
