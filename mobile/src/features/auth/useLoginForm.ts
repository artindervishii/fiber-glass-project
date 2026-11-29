import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { isApiError, toApiError, type ApiError } from '@/api';
import { haptics } from '@/components';

import { signIn } from './session';

export const loginSchema = z.object({
  login: z.string().trim().min(1, 'loginRequired'),
  password: z.string().min(1, 'passwordRequired'),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type LoginFieldError = 'loginRequired' | 'passwordRequired';

/**
 * Login form state: validates on blur and on submit (never while typing), signs in and exposes the
 * server error (mapped to a localized message by the screen).
 */
export function useLoginForm() {
  const [serverError, setServerError] = useState<ApiError | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    defaultValues: { login: '', password: '' },
  });

  const submit = form.handleSubmit(
    async (values) => {
      setServerError(null);
      try {
        await signIn(values);
        haptics.success();
      } catch (error) {
        const apiError = isApiError(error) ? error : toApiError(error);
        setServerError(apiError);
        haptics.warning();
        if (apiError.code === 'AUTH_INVALID_CREDENTIALS') form.resetField('password');
      }
    },
    () => haptics.warning(),
  );

  return {
    control: form.control,
    errors: form.formState.errors,
    submitting: form.formState.isSubmitting,
    serverError,
    clearServerError: () => setServerError(null),
    submit,
  };
}
