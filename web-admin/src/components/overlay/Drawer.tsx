'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { IconButton } from '../button/IconButton';

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Content between the title and the close button (a status badge, a counter). */
  headerExtra?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: 'right' | 'left';
  /** Width class; defaults to the drawn drawer width. */
  widthClassName?: string;
  /** Show the scrim behind the drawer. Review drawers keep the list visible without one. */
  modal?: boolean;
  className?: string;
}

/**
 * Drawers are for reviewing or editing one record without leaving the list: 440 px (520 wide), a 48 px header with
 * the title and Close, a scrolling body, and a footer that stays in view. Focus is trapped while it is modal and
 * Escape closes it.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  headerExtra,
  children,
  footer,
  side = 'right',
  widthClassName = 'w-drawer',
  modal = true,
  className,
}: DrawerProps) {
  const t = useTranslations('common.actions');
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={modal}>
      <DialogPrimitive.Portal>
        {modal ? (
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay-scrim motion-safe:animate-fade-in" />
        ) : null}
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            'fixed inset-y-0 z-50 flex max-w-full flex-col border-admin-border-default bg-surface-default shadow-overlay outline-none',
            side === 'right'
              ? 'right-0 border-l motion-safe:animate-slide-in-right'
              : 'left-0 border-r motion-safe:animate-slide-in-left',
            widthClassName,
            className,
          )}
        >
          <div className="flex h-top-bar shrink-0 items-center gap-8 border-b border-admin-border-default pr-8 pl-20">
            <DialogPrimitive.Title className="min-w-0 truncate fga-heading-dialog text-text-primary">
              {title}
            </DialogPrimitive.Title>
            <div className="flex min-w-0 flex-1 items-center gap-8">{headerExtra}</div>
            <DialogPrimitive.Close asChild>
              <IconButton label={t('close')} icon={<X strokeWidth={1.75} />} noTooltip />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-20">{children}</div>
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-8 border-t border-admin-border-default bg-admin-surface-subtle px-20 py-12">
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
