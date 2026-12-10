'use client';

import { ChevronsUpDown, Globe, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { useId } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@/components/overlay/Menu';
import { cn } from '@/lib/cn';
import { usePreferences } from '@/lib/preferences/PreferencesProvider';
import type { ThemePreference } from '@/lib/preferences/theme';
import { LanguageOptions } from './PreferenceControls';
import { useAccountLabels } from './useAccountLabels';
import { useSignOut } from './useSignOut';

const THEMES = ['light', 'dark', 'system'] as const satisfies readonly ThemePreference[];
const THEME_LABEL = { light: 'themeLight', dark: 'themeDark', system: 'themeSystem' } as const;

/**
 * The account menu: who is signed in, language, appearance, their own password and security, and sign out. Its trigger is the avatar in the top bar,
 * or a row with avatar, name and role at the bottom of the navigation drawer.
 */
export function AccountMenu({ variant = 'avatar' }: { variant?: 'avatar' | 'row' }) {
  const t = useTranslations('shell');
  const account = useAccountLabels();
  const { locale, setLocale, theme, setTheme } = usePreferences();
  const { signOut, pending } = useSignOut();
  const appearanceId = useId();

  return (
    <Menu>
      <MenuTrigger
        aria-label={t('account.label')}
        className={cn(
          'flex shrink-0 items-center rounded-control transition-colors duration-150 outline-none hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring data-[state=open]:bg-status-neutral-subtle',
          variant === 'avatar' ? 'size-control-default justify-center' : 'w-full gap-8 p-4 text-left',
        )}
      >
        <Avatar name={account.name} size={variant === 'avatar' ? 'default' : 'medium'} />
        {variant === 'row' ? (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate fga-body-strong text-text-primary">{account.name}</span>
              {account.role ? (
                <span className="truncate fga-caption text-admin-text-tertiary">{account.role}</span>
              ) : null}
            </span>
            <ChevronsUpDown
              aria-hidden
              className="size-16 shrink-0 text-admin-text-tertiary"
              strokeWidth={1.75}
            />
          </>
        ) : null}
      </MenuTrigger>
      <MenuContent
        align="end"
        side={variant === 'row' ? 'top' : 'bottom'}
        className="w-account-menu max-w-(--radix-dropdown-menu-content-available-width)"
      >
        <div className="flex items-center gap-12 px-8 pt-8 pb-12">
          <Avatar name={account.name} size="large" />
          <div className="min-w-0 flex-1">
            <p className="truncate fga-body-strong text-text-primary">{account.name}</p>
            {account.email ? (
              <p className="truncate fga-caption text-admin-text-tertiary">{account.email}</p>
            ) : null}
            {account.role ? (
              <p className="mt-4 flex items-center gap-4 fga-caption text-admin-text-secondary">
                <ShieldCheck aria-hidden className="size-12 shrink-0" strokeWidth={2} />
                <span className="truncate">{account.role}</span>
              </p>
            ) : null}
          </div>
        </div>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger icon={<Globe aria-hidden strokeWidth={1.75} />} value={t(`languages.${locale}`)}>
            {t('account.language')}
          </MenuSubTrigger>
          <MenuSubContent>
            <LanguageOptions value={locale} onChange={setLocale} />
          </MenuSubContent>
        </MenuSub>
        <div className="flex min-h-control-large items-center gap-8 px-8">
          <span id={appearanceId} className="min-w-0 flex-1 truncate fga-body-default text-text-primary">
            {t('account.appearance')}
          </span>
          <MenuPrimitive.RadioGroup
            value={theme}
            onValueChange={(next) => {
              const chosen = THEMES.find((value) => value === next);
              if (chosen) setTheme(chosen);
            }}
            aria-labelledby={appearanceId}
            className="flex shrink-0 gap-2 rounded-control bg-surface-sunken p-2"
          >
            {THEMES.map((value) => (
              <MenuPrimitive.RadioItem
                key={value}
                value={value}
                onSelect={(event) => event.preventDefault()}
                className={cn(
                  'flex h-24 cursor-default items-center rounded-cell border border-transparent px-8 fga-label text-admin-text-tertiary outline-none select-none',
                  'data-[highlighted]:text-text-primary data-[highlighted]:shadow-focus-ring',
                  'data-[state=checked]:border-admin-border-default data-[state=checked]:bg-surface-raised data-[state=checked]:text-text-primary',
                )}
              >
                {t(`account.${THEME_LABEL[value]}`)}
              </MenuPrimitive.RadioItem>
            ))}
          </MenuPrimitive.RadioGroup>
        </div>
        <MenuSeparator />
        <MenuItem asChild>
          <Link href={'/settings/security' as Route}>
            <KeyRound aria-hidden strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate">{t('account.security')}</span>
          </Link>
        </MenuItem>
        <MenuItem
          icon={pending ? <Spinner /> : <LogOut aria-hidden strokeWidth={1.75} />}
          disabled={pending}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          {pending ? t('account.signingOut') : t('account.signOut')}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
