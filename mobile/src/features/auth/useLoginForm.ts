import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { isApiError, toApiError, type ApiError } from '@/api';
import { haptics } from '@/components';

import { signIn } from './session';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Employee numbers like "FG-2041": letters, digits, dots, dashes, underscores; at least 3 characters. */
const EMPLOYEE_NUMBER = /^[A-Za-z0-9][A-Za-z0-9._-]{2,}$/;

export function isValidLogin(value: string): boolean {
  const login = value.trim();
  return login.includes('@') ? EMAIL.test(login) : EMPLOYEE_NUMBER.test(login);
}

export const loginSchema = z.object({
  login: z.string().trim().min(1, 'loginRequired').refine(isValidLogin, 'loginInvalid'),
  password: z.string().min(1, 'passwordRequired'),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type LoginFieldError = 'loginRequired' | 'loginInvalid' | 'passwordRequired';

/**
 * Login form state: validates on blur and on submit (never while typing), signs in and exposes the
 * server error (mapped to a localized message by the screen).
 */
export function useLoginForm(defaultLogin = '') {
  const [serverError, setServerError] = useState<ApiError | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    defaultValues: { login: defaultLogin, password: '' },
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
