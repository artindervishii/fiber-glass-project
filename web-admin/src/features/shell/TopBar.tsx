'use client';

import { Menu as MenuIcon, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { IconButton } from '@/components/button/IconButton';
import { LogoMark } from '@/components/brand/Logo';
import { Kbd } from '@/components/data/Kbd';
import { Breadcrumbs, type Crumb } from '@/components/navigation/Breadcrumbs';
import { AccountMenu } from './AccountMenu';
import { AlertsButton } from './AlertsButton';
import { LanguageMenu, ThemeSwitch } from './PreferenceControls';
import { QuickActionsMenu } from './QuickActionsMenu';

export interface TopBarProps {
  crumbs: readonly Crumb[];
  title: string;
  onOpenSearch: () => void;
  onOpenNavigation: () => void;
}

/**
 * The 56 px top bar. From 1280 px: breadcrumbs, search box, New, bell, language, theme and account (as drawn
 * at 1440). From 768 px: menu, mark and page title with search, bell and avatar. Phones: a navy bar with
 * menu, title and bell; the account sits at the bottom of the navigation drawer.
 */
export function TopBar({ crumbs, title, onOpenSearch, onOpenNavigation }: TopBarProps) {
  const t = useTranslations('shell');
  return (
    <header className="sticky top-0 z-30 flex h-top-bar shrink-0 items-center gap-12 border-b border-admin-border-default bg-surface-default px-16 max-tablet:border-brand-navy max-tablet:bg-brand-navy desktop:pr-20 desktop:pl-24">
      <IconButton
        label={t('sidebar.open')}
        icon={<MenuIcon strokeWidth={1.75} />}
        size="shell"
        noTooltip
        onClick={onOpenNavigation}
        className="max-tablet:-mx-6 max-tablet:text-text-on-brand max-tablet:hover:bg-admin-sidebar-item-active desktop:hidden"
      />
      <LogoMark className="text-brand-navy max-tablet:hidden desktop:hidden dark:text-text-primary" />
      <p className="min-w-0 flex-1 truncate ui-wordmark text-text-primary max-tablet:fga-heading-dialog max-tablet:text-text-on-brand desktop:hidden">
        {title}
      </p>
      <Breadcrumbs crumbs={crumbs} className="flex-1 max-desktop:hidden" />

      <button
        type="button"
        onClick={onOpenSearch}
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-34 w-search-trigger shrink-0 items-center gap-8 rounded-control border border-admin-border-default bg-admin-surface-subtle pr-8 pl-10 text-left transition-colors outline-none hover:border-admin-border-strong focus-visible:shadow-focus-ring max-desktop:hidden"
      >
        <Search aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate fga-body-default text-admin-text-tertiary">
          {t('search.placeholder')}
        </span>
        <Kbd>{t('search.shortcut')}</Kbd>
      </button>
      <IconButton
        label={t('search.label')}
        icon={<Search strokeWidth={1.75} />}
        size="shell"
        noTooltip
        onClick={onOpenSearch}
        className="max-tablet:hidden desktop:hidden"
      />

      <div className="flex shrink-0 items-center gap-8">
        <div className="max-desktop:hidden">
          <QuickActionsMenu />
        </div>
        <div className="max-tablet:hidden">
          <AlertsButton />
        </div>
        <div className="tablet:hidden">
          <AlertsButton onBrand />
        </div>
        <div className="flex items-center gap-8 max-desktop:hidden">
          <LanguageMenu />
          <ThemeSwitch />
          <span aria-hidden className="mx-2 h-20 w-px bg-admin-border-default" />
          <AccountMenu />
        </div>
        <div className="max-tablet:hidden desktop:hidden">
          <AccountMenu compact />
        </div>
      </div>
    </header>
  );
}
