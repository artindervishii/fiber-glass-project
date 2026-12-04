'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { PAGE_SIZES, type Page, pageRange, pageWindow } from '@/lib/api/pagination';
import { Select } from '../form/Select';

export interface PaginationProps {
  page: Pick<Page<unknown>, 'page' | 'size' | 'totalItems' | 'totalPages'>;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  /** "employees" in "1 – 4 of 48 employees"; defaults to a plain count. */
  itemsLabel?: (total: number) => string;
  pageSizes?: readonly number[];
  className?: string;
}

/** Table footer: range on the left; page size, previous, page numbers and next on the right. */
export function Pagination({
  page,
  onPageChange,
  onPageSizeChange,
  itemsLabel,
  pageSizes = PAGE_SIZES,
  className,
}: PaginationProps) {
  const t = useTranslations('common.table');
  const { from, to, total } = pageRange(page);
  const pages = pageWindow(page.page, page.totalPages);
  const last = Math.max(0, page.totalPages - 1);
  const navButton =
    'inline-flex size-control-default items-center justify-center rounded-control text-admin-text-secondary outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:text-text-disabled [&_svg]:size-16';
  return (
    <nav
      aria-label={t('pagination')}
      className={cn('flex flex-wrap items-center justify-between gap-12 px-12 py-8 tablet:px-16', className)}
    >
      <p className="fga-body-default text-admin-text-tertiary tabular-nums" aria-live="polite">
        {t('range', { from, to, total })}
        {itemsLabel ? ` ${itemsLabel(total)}` : ''}
      </p>
      <div className="flex flex-wrap items-center gap-8">
        {onPageSizeChange ? (
          <Select
            size="filter"
            aria-label={t('rowsPerPage')}
            value={String(page.size)}
            onValueChange={(value) => onPageSizeChange(Number(value))}
            options={pageSizes.map((size) => ({ value: String(size), label: t('perPage', { size }) }))}
            className="w-auto"
          />
        ) : null}
        <button
          type="button"
          className={navButton}
          aria-label={t('previousPage')}
          disabled={page.page <= 0}
          onClick={() => onPageChange(page.page - 1)}
        >
          <ChevronLeft aria-hidden strokeWidth={1.75} />
        </button>
        <ul className="flex items-center gap-2">
          {pages.map((n, index) =>
            n === 'gap' ? (
              <li key={`gap-${index}`} aria-hidden className="w-24 text-center text-admin-text-tertiary">
                …
              </li>
            ) : (
              <li key={n}>
                <button
                  type="button"
                  aria-label={t('pageOf', { page: n, pages: page.totalPages })}
                  aria-current={n - 1 === page.page ? 'page' : undefined}
                  onClick={() => onPageChange(n - 1)}
                  className={cn(
                    'inline-flex h-control-default min-w-32 items-center justify-center rounded-control px-4 fga-body-strong tabular-nums outline-none focus-visible:shadow-focus-ring',
                    n - 1 === page.page
                      ? 'bg-accent-subtle text-admin-accent-strong'
                      : 'text-admin-text-secondary hover:bg-status-neutral-subtle hover:text-text-primary',
                  )}
                >
                  {n}
                </button>
              </li>
            ),
          )}
        </ul>
        <button
          type="button"
          className={navButton}
          aria-label={t('nextPage')}
          disabled={page.page >= last}
          onClick={() => onPageChange(page.page + 1)}
        >
          <ChevronRight aria-hidden strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  );
}
