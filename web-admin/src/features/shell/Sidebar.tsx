'use client';

import { PanelLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LogoMark, Wordmark } from '@/components/brand/Logo';
import { Tooltip } from '@/components/overlay/Tooltip';
import { cn } from '@/lib/cn';
import { storeSidebarPreference } from '@/lib/preferences/client';
import type { SidebarPreference } from '@/lib/preferences/sidebar';
import { breakpoints } from '@/theme/tokens';
import type { DashboardOverview, NavGroup, NavKey } from './navigation';
import { NavList, SIDEBAR_MODE } from './NavList';

/** What `auto` shows at the current width. */
function autoWidth(): 'expanded' | 'collapsed' {
  return window.matchMedia(`(min-width: ${breakpoints.wide}px)`).matches ? 'expanded' : 'collapsed';
}

/** Collapse or expand; a choice that equals the drawn default for this width goes back to `auto`. */
export function nextSidebarPreference(current: SidebarPreference, auto: 'expanded' | 'collapsed') {
  const shown = current === 'auto' ? auto : current;
  const next = shown === 'expanded' ? 'collapsed' : 'expanded';
  return next === auto ? 'auto' : next;
}

export interface SidebarProps {
  groups: readonly NavGroup[];
  activeKey?: NavKey;
  counters?: DashboardOverview;
  preference: SidebarPreference;
  onPreferenceChange: (preference: SidebarPreference) => void;
}

/** The dark sidebar from 1280 px: 256 px with labels, or the 64 px icon rail (shell-and-navigation handoff). */
export function Sidebar({ groups, activeKey, counters, preference, onPreferenceChange }: SidebarProps) {
  const t = useTranslations('shell');
  const classes = SIDEBAR_MODE[preference];

  const toggle = () => {
    const next = nextSidebarPreference(preference, autoWidth());
    storeSidebarPreference(next);
    onPreferenceChange(next);
  };

  const toggleButton = (
    <button
      type="button"
      onClick={toggle}
      className="flex h-34 w-full items-center gap-10 rounded-control px-10 fga-body-default font-medium text-admin-sidebar-text transition-colors outline-none hover:bg-admin-sidebar-item-active hover:text-text-on-brand focus-visible:shadow-focus-ring"
    >
      <PanelLeft aria-hidden className="size-18 shrink-0" strokeWidth={1.75} />
      {preference === 'expanded' ? (
        <span className="truncate">{t('sidebar.collapse')}</span>
      ) : preference === 'collapsed' ? (
        <span className="sr-only">{t('sidebar.expand')}</span>
      ) : (
        <>
          <span className="sr-only wide:not-sr-only wide:truncate">{t('sidebar.collapse')}</span>
          <span className="sr-only wide:hidden">{t('sidebar.expand')}</span>
        </>
      )}
    </button>
  );

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col bg-brand-navy px-12 desktop:flex',
        classes.width,
      )}
    >
      <Link
        href="/"
        className="flex h-top-bar shrink-0 items-center gap-10 rounded-control px-8 text-text-on-brand outline-none focus-visible:shadow-focus-ring"
      >
        <LogoMark />
        <Wordmark className={classes.label} />
      </Link>
      <nav aria-label={t('sidebar.label')} className="-mx-12 min-h-0 flex-1 overflow-y-auto px-12 pb-16">
        <NavList groups={groups} activeKey={activeKey} counters={counters} mode={preference} />
      </nav>
      <div className="shrink-0 pt-6 pb-12">
        {classes.tooltip === undefined ? (
          toggleButton
        ) : (
          <Tooltip content={t('sidebar.expand')} side="right" className={classes.tooltip}>
            {toggleButton}
          </Tooltip>
        )}
      </div>
    </aside>
  );
}
