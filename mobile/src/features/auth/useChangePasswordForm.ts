import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { z } from 'zod';

import { toApiError, type ApiError } from '@/api';
import { haptics } from '@/components';

import {
  changeOwnPassword,
  FALLBACK_PASSWORD_POLICY,
  usePasswordPolicy,
  type PasswordPolicy,
} from './passwordApi';
import { completePasswordChange, signOut } from './session';

/** `forced`: after an administrator's reset or a temporary password. `voluntary`: from Profile. */
export type ChangePasswordMode = 'forced' | 'voluntary';

type LengthRules = Pick<PasswordPolicy, 'minLength' | 'maxLength'>;

export function changePasswordSchema({ minLength, maxLength }: LengthRules) {
  return z
    .object({
      currentPassword: z.string().min(1, 'currentRequired'),
      newPassword: z.string().min(minLength, 'tooShort').max(maxLength, 'tooLong'),
      repeatPassword: z.string(),
    })
    .refine((v) => v.newPassword === v.repeatPassword, { path: ['repeatPassword'], message: 'mismatch' })
    .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'sameAsCurrent' });
}

export type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>;
export type ChangePasswordField = keyof ChangePasswordValues;

/** Message keys under `auth:changePassword.validation`, for client checks and server field codes alike. */
export type PasswordMessageKey =
  | 'currentRequired'
  | 'currentWrong'
  | 'tooShort'
  | 'tooLong'
  | 'tooLongServer'
  | 'guessable'
  | 'mismatch'
  | 'sameAsCurrent';

const EMPTY: ChangePasswordValues = { currentPassword: '', newPassword: '', repeatPassword: '' };

/** Maps the server's field error on the change-password form to a message key (null: generic text). */
export function serverPasswordMessage(field: string, code: string): PasswordMessageKey | null {
  if (field === 'currentPassword') return code === 'INVALID' ? 'currentWrong' : null;
  if (field !== 'newPassword') return null;
  switch (code) {
    case 'TOO_SHORT':
      return 'tooShort';
    case 'TOO_LONG':
      // Over 64 characters or over 72 bytes (letters like ë or ß count twice).
      return 'tooLongServer';
    case 'INVALID':
      return 'guessable';
    case 'NOT_ALLOWED':
      return 'sameAsCurrent';
    default:
      return null;
  }
}

/**
 * Change-password form: the length rules come from GET /auth/password/policy, the server checks everything
 * again. The password fields are emptied after every submit, whatever the outcome.
 *
 * Forced: after the change the session refreshes; the app opens only if the server lifted the restriction.
 * An expired temporary password ends the session with a message on the sign-in screen.
 */
export function useChangePasswordForm(mode: ChangePasswordMode, onChanged?: () => void) {
  const policyQuery = usePasswordPolicy();
  const rules: LengthRules = policyQuery.data ?? FALLBACK_PASSWORD_POLICY;
  const rulesRef = useRef(rules);
  useEffect(() => {
    rulesRef.current = rules;
  }, [rules]);

  const [serverError, setServerError] = useState<ApiError | null>(null);
  /** Forced change saved, but the session couldn't be renewed yet (offline). */
  const [confirmPending, setConfirmPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // The rules can arrive after the form mounted, so the resolver reads the latest ones.
  const resolver: Resolver<ChangePasswordValues> = (values, context, options) =>
    zodResolver(changePasswordSchema(rulesRef.current))(values, context, options);

  const form = useForm<ChangePasswordValues>({
    resolver,
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    defaultValues: EMPTY,
  });

  const finishForcedChange = async () => {
    setConfirming(true);
    try {
      const outcome = await completePasswordChange();
      setConfirmPending(outcome === 'retry');
      if (outcome === 'retry') haptics.warning();
    } finally {
      setConfirming(false);
    }
  };

  const submit = form.handleSubmit(
    async ({ currentPassword, newPassword }) => {
      setServerError(null);
      let failure: ApiError | null = null;
      try {
        await changeOwnPassword(currentPassword, newPassword);
      } catch (error) {
        failure = toApiError(error);
      }
      // Nothing of the passwords stays in the form, whatever the answer.
      form.reset(EMPTY);

      if (failure) {
        haptics.warning();
        if (failure.code === 'AUTH_TEMPORARY_PASSWORD_EXPIRED') {
          await signOut({ reason: 'temporaryPasswordExpired' });
          return;
        }
        setServerError(failure);
        return;
      }
      haptics.success();
      if (mode === 'voluntary') {
        onChanged?.();
        return;
      }
      await finishForcedChange();
    },
    () => haptics.warning(),
  );

  /** Server field error for a field, as a message key (or the raw code for a generic text). */
  const serverFieldError = (
    field: ChangePasswordField,
  ): { key: PasswordMessageKey | null; code: string } | null => {
    const match = serverError?.fieldErrors.find((f) => f.field === field);
    if (!match) return null;
    return { key: serverPasswordMessage(match.field, match.code), code: match.code };
  };

  return {
    control: form.control,
    errors: form.formState.errors,
    submitting: form.formState.isSubmitting,
    rules,
    serverError,
    clearServerError: () => setServerError(null),
    serverFieldError,
    submit,
    confirmPending,
    confirming,
    retryConfirm: finishForcedChange,
  };
}
