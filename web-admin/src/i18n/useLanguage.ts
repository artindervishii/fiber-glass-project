'use client';

import { useLocale } from 'next-intl';
import { languageOf, type Locale } from './config';

/** The app language (en, de, sq). next-intl's own locale is the formatting locale, e.g. en-GB. */
export function useLanguage(): Locale {
  return languageOf(useLocale());
}
