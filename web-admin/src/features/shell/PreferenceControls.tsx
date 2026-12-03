'use client';

import { ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/overlay/Menu';
import { isLocale, LOCALES } from '@/i18n/config';
import { cn } from '@/lib/cn';
import { usePreferences } from '@/lib/preferences/PreferencesProvider';

/**
 * Language switch: "EN ▾" in the top bar, or the bordered "English ▾" button at the top of the sign-in pages.
 * The menu lists Deutsch, English and Shqip.
 */
export function LanguageMenu({ variant = 'bar' }: { variant?: 'bar' | 'auth' }) {
  const t = useTranslations('shell');
  const { locale, setLocale, localePending } = usePreferences();
  return (
    <Menu>
      <MenuTrigger
        aria-label={t('account.languageButton', { language: t(`languages.${locale}`) })}
        aria-busy={localePending || undefined}
        className={cn(
          'flex shrink-0 items-center gap-6 rounded-control text-admin-text-secondary transition-colors outline-none focus-visible:shadow-focus-ring',
          variant === 'bar'
            ? 'h-34 px-8 hover:bg-surface-sunken data-[state=open]:bg-surface-sunken'
            : 'h-32 border border-admin-border-strong bg-surface-default px-10 hover:bg-admin-surface-subtle data-[state=open]:bg-admin-surface-subtle',
        )}
      >
        <Globe aria-hidden className="size-16" strokeWidth={1.75} />
        {variant === 'bar' ? (
          <span className="fg-label-tab">{t(`languageCodes.${locale}`)}</span>
        ) : (
          <span className="fga-body-default font-medium">{t(`languages.${locale}`)}</span>
        )}
        <ChevronDown aria-hidden className={variant === 'bar' ? 'size-12' : 'size-14'} strokeWidth={1.75} />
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

/**
 * Light / dark switch in the top bar (62×30). With the System setting neither is pressed and the one that
 * matches the system is drawn raised.
 */
export function ThemeSwitch() {
  const t = useTranslations('shell');
  const { theme, setTheme } = usePreferences();
  const options = [
    {
      value: 'light' as const,
      label: t('account.lightTheme'),
      icon: Sun,
      systemRaised:
        'bg-surface-default text-text-primary shadow-card dark:bg-transparent dark:text-admin-text-tertiary dark:shadow-none',
    },
    {
      value: 'dark' as const,
      label: t('account.darkTheme'),
      icon: Moon,
      systemRaised: 'dark:bg-surface-default dark:text-text-primary dark:shadow-card',
    },
  ];
  return (
    <div
      role="group"
      aria-label={t('account.themeSwitch')}
      className="flex h-30 shrink-0 gap-2 rounded-control bg-surface-sunken p-2"
    >
      {options.map((option) => {
        const pressed = theme === option.value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            aria-label={option.label}
            onClick={() => setTheme(option.value)}
            className={cn(
              'flex h-full w-28 items-center justify-center rounded-cell text-admin-text-tertiary transition-colors outline-none hover:text-text-primary focus-visible:shadow-focus-ring',
              pressed && 'bg-surface-default text-text-primary shadow-card',
              theme === 'system' && option.systemRaised,
            )}
          >
            <Icon aria-hidden className="size-16" strokeWidth={1.75} />
          </button>
        );
      })}
    </div>
  );
}
