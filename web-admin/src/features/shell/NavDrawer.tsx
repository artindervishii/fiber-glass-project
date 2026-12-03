'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Avatar } from '@/components/data/Avatar';
import { LogoMark, Wordmark } from '@/components/brand/Logo';
import type { DashboardOverview, NavGroup, NavKey } from './navigation';
import { NavList } from './NavList';
import { useAccountLabels } from './useAccountLabels';

export interface NavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly NavGroup[];
  activeKey?: NavKey;
  counters?: DashboardOverview;
}

/** Below 1280 px the navigation is a 300 px drawer from the left over a scrim (Responsive · Mobile 390 · Menu). */
export function NavDrawer({ open, onOpenChange, groups, activeKey, counters }: NavDrawerProps) {
  const t = useTranslations('shell');
  const account = useAccountLabels();
  const close = () => onOpenChange(false);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay-scrim motion-safe:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-nav-drawer max-w-full flex-col bg-brand-navy px-12 outline-none motion-safe:animate-slide-in-left"
        >
          <DialogPrimitive.Title className="sr-only">{t('sidebar.drawerTitle')}</DialogPrimitive.Title>
          <div className="flex h-top-bar shrink-0 items-center gap-10">
            <Link
              href="/"
              onClick={close}
              className="flex min-w-0 flex-1 items-center gap-10 rounded-control px-8 text-text-on-brand outline-none focus-visible:shadow-focus-ring"
            >
              <LogoMark />
              <Wordmark />
            </Link>
            <DialogPrimitive.Close
              aria-label={t('sidebar.close')}
              className="flex size-34 shrink-0 items-center justify-center rounded-control text-admin-sidebar-text outline-none hover:bg-admin-sidebar-item-active hover:text-text-on-brand focus-visible:shadow-focus-ring"
            >
              <X aria-hidden className="size-18" strokeWidth={1.75} />
            </DialogPrimitive.Close>
          </div>
          {/* The drawn drawer reuses the 256 px sidebar column inside its 300 px panel. */}
          <nav
            aria-label={t('sidebar.label')}
            className="-ml-12 min-h-0 w-sidebar-expanded max-w-full flex-1 overflow-y-auto px-12 pb-16"
          >
            <NavList
              groups={groups}
              activeKey={activeKey}
              counters={counters}
              mode="expanded"
              onNavigate={close}
            />
          </nav>
          <div className="flex shrink-0 items-center gap-12 px-10 py-16">
            <Avatar name={account.name} size="medium" />
            <div className="min-w-0">
              <p className="truncate fga-body-strong text-text-on-brand">{account.name}</p>
              {account.role ? (
                <p className="truncate fga-caption text-admin-sidebar-text">{account.role}</p>
              ) : null}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
