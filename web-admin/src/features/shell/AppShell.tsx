'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { Crumb } from '@/components/navigation/Breadcrumbs';
import type { Access, Me } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import type { SidebarPreference } from '@/lib/preferences/sidebar';
import { IdleSignOut } from './IdleSignOut';
import { activeNavItem, NAV_GROUPS, visibleNavigation } from './navigation';
import { NavDrawer } from './NavDrawer';
import { PageMetaProvider, usePageMeta } from './PageMeta';
import { SearchDialog } from './SearchDialog';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useNavCounters } from './useNavCounters';

export interface AppShellProps {
  access: Access;
  profile?: Me;
  sidebar: SidebarPreference;
  /** The session's inactivity window in minutes; the browser signs out after it without input. */
  idleMinutes?: number;
  children: ReactNode;
}

/** The dashboard frame: sidebar or drawer, top bar, global search (Ctrl K) and the page. */
export function AppShell({ access, profile, sidebar, idleMinutes, children }: AppShellProps) {
  return (
    <AccessProvider access={access} profile={profile}>
      {idleMinutes ? <IdleSignOut minutes={idleMinutes} /> : null}
      <PageMetaProvider>
        <ShellFrame access={access} initialSidebar={sidebar}>
          {children}
        </ShellFrame>
      </PageMetaProvider>
    </AccessProvider>
  );
}

function ShellFrame({
  access,
  initialSidebar,
  children,
}: {
  access: Access;
  initialSidebar: SidebarPreference;
  children: ReactNode;
}) {
  const t = useTranslations('shell');
  const pathname = usePathname();
  const meta = usePageMeta();
  const counters = useNavCounters();
  const [sidebar, setSidebar] = useState(initialSidebar);
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);

  // A route change (link, back or forward) closes the drawer; adjusted during render, not in an effect.
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    if (drawerOpen) setDrawerOpen(false);
  }

  const groups = useMemo(() => visibleNavigation(access), [access]);
  // Looked up in the whole navigation, so a page the role may not open still names its section (as drawn for
  // the permission-denied state); the sidebar only lists the visible ones.
  const active = activeNavItem(pathname, NAV_GROUPS);

  const crumbs = useMemo<Crumb[]>(() => {
    const pageCrumbs = meta?.crumbs ?? [];
    if (!active) return [...pageCrumbs];
    const group: Crumb = { label: t(`groups.${active.group.key}`) };
    const section = t(`nav.${active.item.key}`);
    if (pageCrumbs.length === 0) return [group, { label: section }];
    return [group, { label: section, href: active.item.href }, ...pageCrumbs];
  }, [active, meta, t]);

  const title = meta?.title ?? crumbs.at(-1)?.label ?? t('nav.dashboard');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex min-h-dvh bg-background-app">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-control bg-surface-default px-12 py-8 fga-body-strong text-text-primary shadow-overlay focus:not-sr-only focus:fixed focus:top-8 focus:left-8"
      >
        {t('skipToContent')}
      </a>
      <Sidebar
        groups={groups}
        activeKey={active?.item.key}
        counters={counters}
        preference={sidebar}
        onPreferenceChange={setSidebar}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          crumbs={crumbs}
          title={title}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenNavigation={() => setDrawerOpen(true)}
        />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children}
        </main>
      </div>
      <NavDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        groups={groups}
        activeKey={active?.item.key}
        counters={counters}
      />
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
