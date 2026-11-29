import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { errorMessage } from './errors';

/** Returns a function that turns any error into a localized, user-safe message. */
export function useErrorMessage(): (error: unknown) => string {
  const { t } = useTranslation('errors');
  return useCallback((error: unknown) => errorMessage(error, t), [t]);
}
