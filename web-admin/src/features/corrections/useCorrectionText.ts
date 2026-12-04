'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { Correction } from './api';

/** Labels of a request's reason and type. */
export function useCorrectionText() {
  const t = useTranslations('corrections');
  return useMemo(
    () => ({
      reason: (code: Correction['reasonCode']) => t(`reason.${code}`),
      type: (type: Correction['type']) => t(`type.${type}`),
    }),
    [t],
  );
}
