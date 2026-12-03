'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError, type FieldErrorCode } from './errors';

/**
 * Localized text for any error from the API layer: the problem `code` for 4xx, generic text for server,
 * network and timeout failures. The backend's `detail` is never shown.
 */
export function useErrorMessage(): (error: unknown) => string {
  const t = useTranslations('errors');
  return useCallback(
    (error: unknown) => {
      const apiError = error instanceof ApiError ? error : ApiError.fromThrown(error);
      switch (apiError.kind) {
        case 'network':
          return t('network');
        case 'timeout':
          return t('timeout');
        case 'server':
          return apiError.code && apiError.status < 500 ? t(`code.${apiError.code}`) : t('server');
        case 'http':
          return apiError.code ? t(`code.${apiError.code}`) : t('unknown');
      }
    },
    [t],
  );
}

export function useFieldErrorMessage(): (code: FieldErrorCode | undefined) => string {
  const t = useTranslations('errors');
  return useCallback((code) => (code ? t(`field.${code}`) : t('field.default')), [t]);
}

/**
 * Puts a VALIDATION_FAILED problem's field errors on a react-hook-form form. Returns true when at least one
 * field error matched a form field (the caller then needs no extra banner).
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  message: (code: FieldErrorCode) => string,
  fields: readonly Path<T>[],
): boolean {
  if (!(error instanceof ApiError) || error.fieldErrors.length === 0) return false;
  let matched = false;
  for (const fieldError of error.fieldErrors) {
    const field = fields.find((f) => f === fieldError.field);
    if (!field) continue;
    setError(field, { type: 'server', message: message(fieldError.code) });
    matched = true;
  }
  return matched;
}
