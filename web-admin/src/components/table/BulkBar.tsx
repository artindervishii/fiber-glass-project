'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '../button/Button';

/**
 * The bulk bar: while rows are selected it takes the filter bar's place at the top of the table (pass it as the
 * DataTable's `bulkBar`). A navy tint with the count, the actions (Buttons: one primary at most, the rest outline)
 * and Clear selection. It keeps the filter bar's height, so the table does not jump.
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
        'flex flex-wrap items-center gap-8 border-b border-admin-accent-border bg-accent-subtle px-12 py-12 tablet:px-16',
        className,
      )}
    >
      <p className="pr-8 fga-body-strong text-admin-accent-strong tabular-nums" aria-live="polite">
        {t('selected', { count })}
      </p>
      <div className="flex flex-1 flex-wrap items-center gap-8">{children}</div>
      <Button variant="ghost" icon={<X strokeWidth={1.75} />} onClick={onClear}>
        {t('clearSelection')}
      </Button>
    </div>
  );
}
