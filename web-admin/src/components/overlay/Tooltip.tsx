'use client';

import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={200}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

export interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** Extra hint such as a keyboard shortcut, shown dimmed after the text. */
  shortcut?: string;
  /** Extra classes for the bubble, e.g. to hide it where the label is visible anyway. */
  className?: string;
  /** Controlled visibility, for a tooltip that only opens in some cases (e.g. over truncated text). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** The tooltip: the inverted ink (navy with white text, off-white with navy text in dark mode), short labels only. */
export function Tooltip({
  content,
  children,
  side = 'top',
  shortcut,
  className,
  open,
  onOpenChange,
}: TooltipProps) {
  return (
    <TooltipPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className={cn(
            'z-50 flex items-center gap-8 rounded-control bg-action-primary px-8 py-4 fga-label text-action-on-primary shadow-overlay motion-safe:animate-fade-in',
            className,
          )}
        >
          {content}
          {shortcut ? <kbd className="ui-micro text-action-on-primary/70">{shortcut}</kbd> : null}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
