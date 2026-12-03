'use client';

import { ArrowRight, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Kbd } from '@/components/data/Kbd';
import { EmptyState } from '@/components/feedback/States';
import { useAccess } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { visibleNavigation } from './navigation';
import { visibleQuickActions } from './quickActions';
import { filterSearchItems, type SearchItem } from './searchItems';

export interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global search (Ctrl K): jump to a section or start a quick action. Records (employees, requests, projects)
 * join the results once the search endpoint is wired in; until then the dialog never shows invented rows.
 */
export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const t = useTranslations('shell');
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-overlay-scrim px-16 pt-top-bar pb-16 motion-safe:animate-fade-in tablet:pb-40">
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="mt-40 flex min-h-0 w-full max-w-search flex-col overflow-hidden rounded-dialog border border-admin-border-default bg-surface-default shadow-overlay outline-none motion-safe:animate-scale-in max-tablet:mt-0"
          >
            <DialogPrimitive.Title className="sr-only">{t('search.dialogTitle')}</DialogPrimitive.Title>
            {open ? <SearchPanel onClose={() => onOpenChange(false)} /> : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const t = useTranslations('shell');
  const format = useFormatter();
  const now = useNow();
  const router = useRouter();
  const access = useAccess();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<SearchItem[]>(() => {
    const pages = visibleNavigation(access).flatMap((group) =>
      group.items.map((item) => ({
        id: `page-${item.key}`,
        section: 'pages' as const,
        label: t(`nav.${item.key}`),
        hint: t(`groups.${group.key}`),
        href: item.href,
        icon: item.icon,
      })),
    );
    const month = format.dateTime(now, { month: 'long', year: 'numeric' });
    const actions = visibleQuickActions(access).map((action) => ({
      id: `action-${action.key}`,
      section: 'actions' as const,
      label: t(`quickActions.${action.key}`),
      hint: t(`quickActions.${action.key}Hint`, { month }),
      href: action.href,
      icon: action.icon,
    }));
    return [...pages, ...actions];
  }, [access, format, now, t]);

  const results = useMemo(() => filterSearchItems(items, query), [items, query]);
  const active = results[Math.min(activeIndex, results.length - 1)];

  const open = (item: SearchItem) => {
    onClose();
    router.push(item.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(
        (index) => (Math.min(index, results.length - 1) + step + results.length) % results.length,
      );
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      open(active);
    }
  };

  const sections = (['pages', 'actions'] as const)
    .map((section) => ({ section, items: results.filter((item) => item.section === section) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <div className="flex h-top-bar shrink-0 items-center gap-12 border-b border-admin-border-default px-16">
        <Search aria-hidden className="size-20 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
        <input
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
          aria-label={t('search.inputLabel')}
          placeholder={t('search.inputPlaceholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent ui-search-input text-text-primary caret-accent-default outline-none placeholder:text-admin-text-tertiary"
        />
        {query ? (
          <span className="shrink-0 fga-caption text-admin-text-tertiary" aria-live="polite">
            {t('search.results', { count: results.length })}
          </span>
        ) : null}
      </div>

      {results.length > 0 ? (
        <div
          id={listId}
          role="listbox"
          aria-label={t('search.label')}
          className="min-h-0 overflow-y-auto py-6"
        >
          {sections.map(({ section, items: sectionItems }) => (
            <div key={section} role="group" aria-labelledby={`${listId}-${section}`}>
              <p
                id={`${listId}-${section}`}
                className="px-16 pt-6 pb-4 fga-overline text-admin-text-tertiary"
              >
                {t(section === 'pages' ? 'search.jumpTo' : 'search.quickActions')}
              </p>
              {sectionItems.map((item) => {
                const selected = item.id === active?.id;
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    id={`${listId}-${item.id}`}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => setActiveIndex(results.indexOf(item))}
                    onClick={() => open(item)}
                    className={cn(
                      'mx-6 flex h-48 cursor-pointer items-center gap-12 rounded-control px-12',
                      selected && 'bg-surface-sunken',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'flex size-32 shrink-0 items-center justify-center rounded-control',
                        item.section === 'actions'
                          ? 'bg-accent-subtle text-admin-accent-strong'
                          : 'bg-admin-surface-subtle text-admin-text-secondary',
                      )}
                    >
                      <Icon className="size-16" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate fg-label-caption text-text-primary">{item.label}</span>
                      <span className="block truncate fga-caption text-admin-text-tertiary">{item.hint}</span>
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-16 shrink-0 text-text-disabled"
                      strokeWidth={1.75}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          live
          className="py-32"
          title={t('search.noResultsTitle', { query })}
          actions={<Button onClick={() => setQuery('')}>{t('search.clear')}</Button>}
        >
          {t('search.noResultsBody')}
        </EmptyState>
      )}

      <div className="flex h-40 shrink-0 items-center gap-16 border-t border-admin-border-default bg-admin-surface-subtle px-16 max-tablet:hidden">
        <span className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
          <Kbd>{t('search.keys.up')}</Kbd>
          <Kbd>{t('search.keys.down')}</Kbd>
          {t('search.hints.navigate')}
        </span>
        <span className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
          <Kbd>{t('search.keys.enter')}</Kbd>
          {t('search.hints.open')}
        </span>
        <span className="ml-auto flex items-center gap-6 fga-caption text-admin-text-tertiary">
          <Kbd>{t('search.keys.esc')}</Kbd>
          {t('search.hints.close')}
        </span>
      </div>
    </>
  );
}
