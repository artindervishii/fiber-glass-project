'use client';

import { ChevronDown, Globe, LogOut, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { useId } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { Badge } from '@/components/feedback/StatusBadge';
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
 * Account button and menu (Dashboard · Account menu): who is signed in, language, appearance and sign out.
 * `compact` shows only the avatar (tablet and phone top bar).
 */
export function AccountMenu({ compact = false }: { compact?: boolean }) {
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
          'flex shrink-0 items-center rounded-control transition-colors outline-none focus-visible:shadow-focus-ring',
          compact
            ? 'size-34 justify-center'
            : 'min-w-0 gap-8 py-4 pr-6 pl-4 hover:bg-surface-sunken data-[state=open]:bg-surface-sunken',
        )}
      >
        <Avatar name={account.name} />
        {compact ? null : (
          <>
            <span className="flex min-w-0 flex-col text-left">
              <span className="truncate fg-label-tab text-text-primary">{account.name}</span>
              {account.role ? (
                <span className="truncate ui-micro text-admin-text-tertiary">{account.role}</span>
              ) : null}
            </span>
            <ChevronDown aria-hidden className="size-14 shrink-0 text-text-primary" strokeWidth={1.75} />
          </>
        )}
      </MenuTrigger>
      <MenuContent
        align="end"
        className="w-account-menu max-w-(--radix-dropdown-menu-content-available-width)"
      >
        <div className="flex flex-col items-start gap-10 px-10 pt-10 pb-12">
          <div className="flex w-full items-center gap-10">
            <Avatar name={account.name} size="large" />
            <div className="min-w-0 flex-1">
              <p className="truncate fga-body-strong text-text-primary">{account.name}</p>
              {account.email ? (
                <p className="truncate fga-caption text-admin-text-tertiary">{account.email}</p>
              ) : null}
            </div>
          </div>
          {account.role ? (
            <Badge tone="accent" icon={ShieldCheck}>
              {account.role}
            </Badge>
          ) : null}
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
        <div className="flex min-h-control-large items-center gap-10 px-10">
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
                  'flex h-control-small cursor-default items-center rounded-cell px-10 fga-body-default text-admin-text-tertiary outline-none select-none',
                  'data-[highlighted]:text-text-primary data-[highlighted]:shadow-focus-ring',
                  'data-[state=checked]:bg-surface-default data-[state=checked]:text-text-primary data-[state=checked]:shadow-card',
                )}
              >
                {t(`account.${THEME_LABEL[value]}`)}
              </MenuPrimitive.RadioItem>
            ))}
          </MenuPrimitive.RadioGroup>
        </div>
        <MenuSeparator />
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
