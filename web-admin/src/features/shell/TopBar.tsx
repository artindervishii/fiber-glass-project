'use client';

import { Menu as MenuIcon, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { IconButton } from '@/components/button/IconButton';
import { Kbd } from '@/components/data/Kbd';
import { AccountMenu } from './AccountMenu';
import { AlertsButton } from './AlertsButton';
import { QuickActionsMenu } from './QuickActionsMenu';

export interface TopBarProps {
  /** The page's short title, shown below 1024 px where there is no sidebar. */
  title: string;
  onOpenSearch: () => void;
  onOpenNavigation: () => void;
}

/**
 * The 48 px top bar on the neutral surface. From 1024 px: the search field, New, the bell and the account
 * (language and theme are in the account menu); the sidebar and the page header say where you are. Below
 * 1024 px: menu, page title, search and bell; on phones the account sits at the bottom of the navigation drawer.
 */
export function TopBar({ title, onOpenSearch, onOpenNavigation }: TopBarProps) {
  const t = useTranslations('shell');
  return (
    <header className="sticky top-0 z-30 flex h-top-bar shrink-0 items-center gap-8 border-b border-admin-border-default bg-surface-default px-12 tablet:px-16 laptop:gap-12 laptop:px-24">
      <IconButton
        label={t('sidebar.open')}
        icon={<MenuIcon strokeWidth={1.75} />}
        noTooltip
        onClick={onOpenNavigation}
        className="-ml-4 laptop:hidden"
      />
      <p className="min-w-0 flex-1 truncate fga-heading-card text-text-primary laptop:hidden">{title}</p>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-keyshortcuts="Control+K Meta+K"
        className="mr-auto flex h-control-default w-search-trigger min-w-0 shrink items-center gap-8 rounded-control border border-admin-border-default bg-admin-surface-subtle pr-4 pl-8 text-left transition-colors duration-150 outline-none hover:border-admin-border-strong focus-visible:shadow-focus-ring max-laptop:hidden"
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
        noTooltip
        onClick={onOpenSearch}
        className="laptop:hidden"
      />

      <div className="flex shrink-0 items-center gap-4 laptop:gap-8">
        <div className="max-laptop:hidden">
          <QuickActionsMenu />
        </div>
        <AlertsButton />
        <div className="max-tablet:hidden">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
