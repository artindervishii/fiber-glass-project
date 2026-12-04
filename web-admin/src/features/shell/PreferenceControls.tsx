'use client';

import { ChevronDown, Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/overlay/Menu';
import { isLocale, LOCALES } from '@/i18n/config';
import { usePreferences } from '@/lib/preferences/PreferencesProvider';

/** The bordered "English ▾" language button at the top of the sign-in pages: Deutsch, English and Shqip. */
export function LanguageMenu() {
  const t = useTranslations('shell');
  const { locale, setLocale, localePending } = usePreferences();
  return (
    <Menu>
      <MenuTrigger
        aria-label={t('account.languageButton', { language: t(`languages.${locale}`) })}
        aria-busy={localePending || undefined}
        className="flex h-control-default shrink-0 items-center gap-6 rounded-control border border-admin-border-strong bg-surface-default px-12 text-text-primary transition-colors duration-150 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring data-[state=open]:bg-admin-surface-subtle"
      >
        <Globe aria-hidden className="size-16 text-admin-text-tertiary" strokeWidth={1.75} />
        <span className="fga-body-strong">{t(`languages.${locale}`)}</span>
        <ChevronDown aria-hidden className="size-16 text-admin-text-tertiary" strokeWidth={1.75} />
      </MenuTrigger>
      <MenuContent align="end" label={t('account.language')}>
        <LanguageOptions value={locale} onChange={setLocale} />
      </MenuContent>
    </Menu>
  );
}

/** As drawn: each language by its own name, in alphabetical order of those names. */
const LANGUAGE_ORDER = ['de', 'en', 'sq'] as const satisfies readonly (typeof LOCALES)[number][];

/** The three languages as radio items (Deutsch, English, Shqip). */
export function LanguageOptions({
  value,
  onChange,
}: {
  value: string;
  onChange: (locale: (typeof LOCALES)[number]) => void;
}) {
  const t = useTranslations('shell');
  return (
    <MenuRadioGroup
      value={value}
      onValueChange={(next) => {
        if (isLocale(next) && next !== value) onChange(next);
      }}
    >
      {LANGUAGE_ORDER.map((code) => (
        <MenuRadioItem key={code} value={code}>
          <span lang={code}>{t(`languages.${code}`)}</span>
        </MenuRadioItem>
      ))}
    </MenuRadioGroup>
  );
}
