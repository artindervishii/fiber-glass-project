export const LOCALES = ['en', 'de', 'sq'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Cookie holding the language picked on this browser (sign-in page or account menu). */
export const LOCALE_COOKIE = 'fg_locale';

/**
 * The locale dates and numbers are formatted in. English follows the British style the design draws
 * ("Fri 27 Nov 2026", 24-hour clock); German and Albanian use their own.
 */
export const FORMAT_LOCALES = { en: 'en-GB', de: 'de', sq: 'sq' } as const satisfies Record<Locale, string>;

/** What next-intl calls the locale: the formatting locale of an app language. */
export type FormatLocale = (typeof FORMAT_LOCALES)[Locale];

/** The app language of a formatting locale ("en-GB" → "en"). */
export function languageOf(formatLocale: string): Locale {
  const base = formatLocale.split('-')[0]?.toLowerCase();
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Picks the best supported language from an Accept-Language header. */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
    })
    .filter((entry) => entry.tag && !Number.isNaN(entry.q) && entry.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
