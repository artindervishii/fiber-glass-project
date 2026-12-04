'use client';

import { SlidersHorizontal, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '../button/Button';
import { Counter } from '../data/Counter';
import { SearchInput } from '../form/Input';
import { Popover, PopoverContent, PopoverTrigger } from '../overlay/Popover';

export interface ActiveFilter {
  key: string;
  /** "Team: Crew 4", already localized. */
  label: ReactNode;
  /** Name used in "Remove filter …". */
  name: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  /** The search field on the left (280 px; full width on phones). */
  search?: { value: string; onValueChange: (value: string) => void; label: string; placeholder?: string };
  /** The two or three filters people use most, inline: FilterChips (or SegmentedControl). */
  filters?: ReactNode;
  /** Everything else, in the "Filters" popover: Fields with Selects, date ranges, checkboxes. */
  moreFilters?: ReactNode;
  /** How many of the popover's filters are on (shown on the Filters button). */
  moreCount?: number;
  /** Removable chips for the filters that are on but not visible inline (the popover's), under the bar. */
  active?: readonly ActiveFilter[];
  /** Clears the search and every filter; shown while anything is on. */
  onClearAll?: () => void;
  /** Table actions on the right: Columns, Export. */
  actions?: ReactNode;
  className?: string;
}

/**
 * The filter bar at the top of a DataTable (its `toolbar`): search, the common filters inline, the rest in a
 * "Filters" popover, chips for the active popover filters, and Clear all. Filters apply at once.
 */
export function FilterBar({
  search,
  filters,
  moreFilters,
  moreCount = 0,
  active = [],
  onClearAll,
  actions,
  className,
}: FilterBarProps) {
  const t = useTranslations('common.filters');
  const anyOn = Boolean(search?.value) || moreCount > 0 || active.length > 0;
  return (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-8', className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-8">
        {search ? (
          <SearchInput
            value={search.value}
            onValueChange={search.onValueChange}
            aria-label={search.label}
            placeholder={search.placeholder ?? search.label}
            containerClassName="w-full tablet:w-search-field"
          />
        ) : null}
        {filters}
        {moreFilters ? (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                icon={<SlidersHorizontal strokeWidth={1.75} />}
                trailingIcon={
                  moreCount > 0 ? (
                    <Counter value={moreCount} tone="accent" label={t('activeCount', { count: moreCount })} />
                  ) : undefined
                }
              >
                {t('label')}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              label={t('label')}
              className="flex w-filter-popover max-w-[calc(100vw-var(--spacing-16))] flex-col gap-16 p-16"
            >
              {moreFilters}
            </PopoverContent>
          </Popover>
        ) : null}
        {onClearAll && anyOn && active.length === 0 ? (
          <Button variant="ghost" onClick={onClearAll}>
            {t('clearAll')}
          </Button>
        ) : null}
        {actions ? <div className="ml-auto flex flex-wrap items-center gap-8">{actions}</div> : null}
      </div>
      {active.length > 0 ? (
        <ul aria-label={t('active')} className="flex flex-wrap items-center gap-8">
          {active.map((filter) => (
            <li key={filter.key}>
              <span className="inline-flex h-control-small items-center gap-4 rounded-control border border-admin-accent-border bg-accent-subtle pr-2 pl-8 fga-label text-admin-accent-strong">
                {filter.label}
                <button
                  type="button"
                  onClick={filter.onRemove}
                  aria-label={t('remove', { filter: filter.name })}
                  className="inline-flex size-24 items-center justify-center rounded-cell outline-none hover:bg-admin-accent-border focus-visible:shadow-focus-ring [&_svg]:size-12"
                >
                  <X aria-hidden strokeWidth={2} />
                </button>
              </span>
            </li>
          ))}
          {onClearAll ? (
            <li>
              <Button variant="link" size="small" onClick={onClearAll}>
                {t('clearAll')}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
