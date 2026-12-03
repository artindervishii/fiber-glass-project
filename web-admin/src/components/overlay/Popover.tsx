'use client';

import { Popover as PopoverPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;
export const PopoverAnchor = PopoverPrimitive.Anchor;

/** A floating card for pickers and filter panels; same frame as menus. */
export function PopoverContent({
  children,
  align = 'start',
  side = 'bottom',
  className,
  label,
}: {
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  className?: string;
  label?: string;
}) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align={align}
        side={side}
        sideOffset={4}
        collisionPadding={8}
        aria-label={label}
        className={cn(
          'z-50 rounded-card border border-admin-border-default bg-surface-default shadow-overlay outline-none motion-safe:animate-fade-in',
          className,
        )}
      >
        {children}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
