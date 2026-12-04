'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { LogoMark, Wordmark } from '@/components/brand/Logo';
import type { DashboardOverview, NavGroup, NavKey } from './navigation';
import { AccountMenu } from './AccountMenu';
import { NavList } from './NavList';

export interface NavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly NavGroup[];
  activeKey?: NavKey;
  counters?: DashboardOverview;
}

/** Below 1024 px the navigation is a 280 px drawer from the left over a scrim, with the account at the bottom. */
export function NavDrawer({ open, onOpenChange, groups, activeKey, counters }: NavDrawerProps) {
  const t = useTranslations('shell');
  const close = () => onOpenChange(false);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay-scrim motion-safe:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-nav-drawer max-w-full flex-col border-r border-admin-border-default bg-surface-default px-8 shadow-overlay outline-none motion-safe:animate-slide-in-left"
        >
          <DialogPrimitive.Title className="sr-only">{t('sidebar.drawerTitle')}</DialogPrimitive.Title>
          <div className="-mx-8 flex h-top-bar shrink-0 items-center gap-8 border-b border-admin-border-default pr-8 pl-12">
            <Link
              href="/"
              onClick={close}
              className="flex min-w-0 flex-1 items-center gap-8 rounded-control px-8 text-text-primary outline-none focus-visible:shadow-focus-ring"
            >
              <LogoMark className="size-24" />
              <Wordmark />
            </Link>
            <DialogPrimitive.Close
              aria-label={t('sidebar.close')}
              className="flex size-control-default shrink-0 items-center justify-center rounded-control text-admin-text-secondary outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring"
            >
              <X aria-hidden className="size-16" strokeWidth={1.75} />
            </DialogPrimitive.Close>
          </div>
          <nav aria-label={t('sidebar.label')} className="-mx-8 min-h-0 flex-1 overflow-y-auto px-8 pb-16">
            <NavList
              groups={groups}
              activeKey={activeKey}
              counters={counters}
              mode="expanded"
              onNavigate={close}
            />
          </nav>
          <div className="-mx-8 shrink-0 border-t border-admin-border-default p-8">
            <AccountMenu variant="row" />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
