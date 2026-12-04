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
  return window.matchMedia(`(min-width: ${breakpoints.desktop}px)`).matches ? 'expanded' : 'collapsed';
}

/** Collapse or expand; a choice that equals the default for this width goes back to `auto`. */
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

/**
 * The sidebar from 1024 px: a neutral surface with a 1 px border, 232 px with labels or the 56 px icon rail with
 * tooltips. `auto` shows the rail below 1280 px and labels from there.
 */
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
      className="flex h-32 w-full items-center gap-8 rounded-control px-12 fga-body-default text-admin-sidebar-text transition-colors duration-150 outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring"
    >
      <PanelLeft aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
      {preference === 'expanded' ? (
        <span className="truncate">{t('sidebar.collapse')}</span>
      ) : preference === 'collapsed' ? (
        <span className="sr-only">{t('sidebar.expand')}</span>
      ) : (
        <>
          <span className="sr-only desktop:not-sr-only desktop:truncate">{t('sidebar.collapse')}</span>
          <span className="sr-only desktop:hidden">{t('sidebar.expand')}</span>
        </>
      )}
    </button>
  );

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-admin-border-default bg-surface-default px-8 laptop:flex',
        classes.width,
      )}
    >
      <Link
        href="/"
        className="-mx-8 flex h-top-bar shrink-0 items-center gap-8 border-b border-admin-border-default px-20 text-text-primary outline-none focus-visible:shadow-focus-ring"
      >
        <LogoMark className="size-24" />
        <Wordmark className={classes.label} />
      </Link>
      <nav aria-label={t('sidebar.label')} className="-mx-8 min-h-0 flex-1 overflow-y-auto px-8 pb-16">
        <NavList groups={groups} activeKey={activeKey} counters={counters} mode={preference} />
      </nav>
      <div className="-mx-8 shrink-0 border-t border-admin-border-default px-8 py-8">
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
