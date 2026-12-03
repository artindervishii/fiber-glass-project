'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * The bulk bar floats above the table while rows are selected (Bulk actions board): navy bar with the count,
 * the actions and a clear button. Actions inside use `bulkActionClasses` or Button variant "success".
 */
export function BulkBar({
  count,
  onClear,
  children,
  className,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations('common.table');
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label={t('bulkActions')}
      className={cn(
        'flex flex-wrap items-center gap-8 rounded-card bg-brand-navy px-16 py-8 text-text-on-brand shadow-overlay',
        className,
      )}
    >
      <p className="pr-8 fga-body-strong" aria-live="polite">
        {t('selected', { count })}
      </p>
      <div className="flex flex-1 flex-wrap items-center gap-8">{children}</div>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('clearSelection')}
        className="inline-flex size-control-default items-center justify-center rounded-control text-text-on-brand-muted outline-none hover:text-text-on-brand focus-visible:shadow-focus-ring [&_svg]:size-16"
      >
        <X aria-hidden strokeWidth={1.75} />
      </button>
    </div>
  );
}

/** A secondary action on the navy bulk bar ("Request clarification", "Export"). */
export const bulkActionClasses =
  'inline-flex h-control-default items-center gap-6 rounded-control border border-overlay-on-brand-divider px-12 fga-body-default font-medium text-text-on-brand outline-none hover:bg-admin-sidebar-item-active focus-visible:shadow-focus-ring disabled:opacity-45 [&_svg]:size-16';
