import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A key hint ("Ctrl K", "E", "Esc"): Inter 500 11/18 on a bordered chip, as in menus and the search footer. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-20 min-w-20 shrink-0 items-center justify-center rounded-cell border border-admin-border-strong bg-surface-default px-6 ui-counter font-medium text-admin-text-tertiary',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
