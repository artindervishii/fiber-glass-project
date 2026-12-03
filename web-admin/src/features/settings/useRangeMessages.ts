'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { RangeMessages } from './fields';

/** Localized "out of range" messages for number and h:mm fields. */
export function useRangeMessages(): RangeMessages {
  const t = useTranslations('settings.validation');
  return useMemo(
    () => ({
      number: (min, max) => t('number', { min, max }),
      duration: (min, max) => t('duration', { min, max }),
    }),
    [t],
  );
}
