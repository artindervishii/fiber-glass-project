'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { z } from 'zod';
import type { components } from '@/api/schema';
import type { FieldErrorCode } from '@/lib/api/errors';
import { useFieldErrorMessage } from '@/lib/api/messages';
import { getAuthRoute } from './api';

export type PasswordPolicy = components['schemas']['PasswordPolicyResponse'];

/** Length limits for a new password; unknown (undefined) while the rules load or when they could not be read. */
export interface PasswordLimits {
  min?: number;
  max?: number;
}

export const passwordPolicyKey = ['auth', 'password-policy'] as const;

/**
 * The company's rules for new passwords (`GET /auth/password/policy`, public), for the hints and the length check
 * of every form that sets one. The backend checks every password again, including whether it is easy to guess.
 */
export function usePasswordPolicy(enabled = true) {
  return useQuery({
    queryKey: passwordPolicyKey,
    queryFn: ({ signal }) => getAuthRoute<PasswordPolicy>('/api/auth/password/policy', signal),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function policyLimits(policy: PasswordPolicy | undefined): PasswordLimits {
  return policy ? { min: policy.minLength, max: policy.maxLength } : {};
}

interface PasswordSchemaMessages {
  required: string;
  tooShort: string;
  tooLong: string;
}

/**
 * A new password within the known limits. Without limits only an empty value is refused here; the backend's
 * answer (TOO_SHORT, TOO_LONG, INVALID) then lands on the field.
 */
export function newPasswordSchema(limits: PasswordLimits, messages: PasswordSchemaMessages) {
  let schema = z.string().min(1, messages.required);
  if (limits.min !== undefined) schema = schema.min(limits.min, messages.tooShort);
  if (limits.max !== undefined) schema = schema.max(limits.max, messages.tooLong);
  return schema;
}

/** The texts every new-password field shares: the hint and the messages for the backend's field codes. */
export function usePasswordText(limits: PasswordLimits) {
  const t = useTranslations('auth.password');
  const fieldMessage = useFieldErrorMessage();
  const { min, max } = limits;

  const hint = min !== undefined && max !== undefined ? t('hint', { min, max }) : t('hintWithoutLength');
  const tooShort = min !== undefined ? t('tooShort', { min }) : t('tooShortUnknown');
  const tooLong = max !== undefined ? t('tooLong', { max }) : fieldMessage('TOO_LONG');
  const guessable = t('guessable');

  /** Text for a field error the backend gave a new password; NOT_ALLOWED depends on the form, so it is passed in. */
  const forCode = useCallback(
    (code: FieldErrorCode, notAllowed?: string): string => {
      switch (code) {
        case 'TOO_SHORT':
          return tooShort;
        case 'TOO_LONG':
          return tooLong;
        case 'INVALID':
          return guessable;
        case 'NOT_ALLOWED':
          return notAllowed ?? fieldMessage(code);
        default:
          return fieldMessage(code);
      }
    },
    [fieldMessage, guessable, tooLong, tooShort],
  );

  const schemaMessages = useMemo(
    () => ({ required: fieldMessage('REQUIRED'), tooShort, tooLong }),
    [fieldMessage, tooLong, tooShort],
  );

  return { hint, tooShort, tooLong, guessable, forCode, schemaMessages };
}
