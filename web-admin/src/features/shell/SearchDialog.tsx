'use client';

import { ArrowRight, History, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type KeyboardEvent, type ReactNode, useId, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { Kbd } from '@/components/data/Kbd';
import { EmptyState } from '@/components/feedback/States';
import { isBadgeStatus, StatusBadge } from '@/components/feedback/StatusBadge';
import {
  MIN_QUERY_LENGTH,
  type RecentEntry,
  type ResultType,
  type SearchResult,
  useDebounced,
  useRecentSearches,
  useRecordSearch,
  useRememberSearch,
} from '@/features/search/api';
import { RESULT_ICONS, RESULT_TYPES, resultHref } from '@/features/search/resultView';
import { useResultText } from '@/features/search/useResultText';
import { visibleSections } from '@/features/settings/sections';
import { useAccess } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { visibleNavigation } from './navigation';
import { visibleQuickActions } from './quickActions';
import { visibleSubPages } from './subPages';
import { filterSearchItems, type SearchItem } from './searchItems';

export interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global search (Ctrl K; Global search · Recent, Results, No results): recent searches and quick actions while
 * the field is empty; records from the backend, pages and actions while typing.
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

type Section = 'recent' | ResultType | 'pages' | 'actions';

interface Option {
  id: string;
  section: Section;
  title: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  badge?: ReactNode;
  trailing: ReactNode;
  select: () => void;
}

/** A 16 px icon in a 32 px slot, so icons line up with the people's avatars; no tinted tile. */
const tileClasses = 'flex size-32 shrink-0 items-center justify-center [&_svg]:size-16';

function Tile({ tone, children }: { tone: 'plain' | 'accent' | 'warning'; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        tileClasses,
        tone === 'accent' && 'text-admin-accent-strong',
        tone === 'warning' && 'text-status-warning-text',
        tone === 'plain' && 'text-admin-text-tertiary',
      )}
    >
      {children}
    </span>
  );
}

const arrow = <ArrowRight aria-hidden className="size-16 shrink-0 text-text-disabled" strokeWidth={1.75} />;

function SearchPanel({ onClose }: { onClose: () => void }) {
  const t = useTranslations('shell');
  const tSettings = useTranslations('settings');
  const format = useFormatter();
  const now = useNow();
  const router = useRouter();
  const access = useAccess();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const typed = query.trim();
  const settled = useDebounced(typed);
  const searchable = settled.length >= MIN_QUERY_LENGTH;
  const records = useRecordSearch(settled, includeArchived);
  const recent = useRecentSearches(typed === '');
  const remember = useRememberSearch();
  const resultText = useResultText();

  const go = (href: SearchItem['href']) => {
    onClose();
    router.push(href);
  };
  const openRecord = (result: Pick<SearchResult, 'type' | 'id'>) => {
    remember.mutate({ resultType: result.type, resultId: result.id });
    go(resultHref(result));
  };

  const localItems = useMemo<SearchItem[]>(() => {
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
    // Pages inside sections (leave balances, settings sections, …) are found by name too, hinted with their section.
    const subPages = visibleSubPages(access).map((page) => ({
      id: `subpage-${page.key}`,
      section: 'pages' as const,
      label: t(`search.pages.${page.key}`),
      hint: t(`nav.${page.parent}`),
      href: page.href,
      icon: page.icon,
    }));
    const settingsPages = visibleSections(access).map((section) => ({
      id: `settings-${section.slug}`,
      section: 'pages' as const,
      label: tSettings(`sections.${section.slug}.nav`),
      hint: t('nav.settings'),
      href: section.href,
      icon: section.icon,
    }));
    const month = format.dateTime(now, { month: 'long', year: 'numeric' });
    const actions = visibleQuickActions(access).map((action) => ({
      id: `action-${action.key}`,
      section: 'actions' as const,
      label: t(`quickActions.${action.key}`),
      hint: t(`quickActions.${action.key}Hint`, { month }),
      href: action.href,
      icon: action.icon,
    }));
    return [...pages, ...subPages, ...settingsPages, ...actions];
  }, [access, format, now, t, tSettings]);

  // Rebuilt each render: a few dozen rows at most.
  const options = ((): Option[] => {
    const local = (items: SearchItem[]): Option[] =>
      items.map((item) => {
        const Icon = item.icon;
        return {
          id: item.id,
          section: item.section,
          title: item.label,
          hint: item.hint,
          icon: (
            <Tile tone={item.section === 'actions' ? 'accent' : 'plain'}>
              <Icon strokeWidth={1.75} />
            </Tile>
          ),
          trailing: arrow,
          select: () => go(item.href),
        };
      });

    if (typed === '') {
      const recentOptions = (recent.data ?? []).flatMap((entry: RecentEntry): Option[] => {
        if (entry.kind === 'QUERY' && entry.query) {
          const text = entry.query;
          return [
            {
              id: `recent-${entry.id}`,
              section: 'recent',
              title: text,
              hint: t('search.recentQuery'),
              icon: (
                <Tile tone="plain">
                  <Search strokeWidth={1.75} />
                </Tile>
              ),
              trailing: arrow,
              select: () => {
                setQuery(text);
                setActiveIndex(0);
              },
            },
          ];
        }
        const result = entry.result;
        if (!result) return [];
        const text = resultText(result, '');
        return [
          {
            id: `recent-${entry.id}`,
            section: 'recent',
            title: text.title,
            hint: (
              <>
                {t(`search.types.${result.type}`)}
                {text.hint ? <> · {text.hint}</> : null}
              </>
            ),
            icon: (
              <Tile tone="plain">
                <History strokeWidth={1.75} />
              </Tile>
            ),
            trailing: arrow,
            select: () => openRecord(result),
          },
        ];
      });
      return [...recentOptions, ...local(localItems.filter((item) => item.section === 'actions'))];
    }

    const groups = searchable ? (records.data?.groups ?? []) : [];
    const recordOptions = RESULT_TYPES.flatMap((type) =>
      (groups.find((group) => group.type === type)?.items ?? []).map((result): Option => {
        const text = resultText(result, settled);
        const Icon = RESULT_ICONS[type];
        return {
          id: `${type}-${result.id}`,
          section: type,
          title: text.title,
          hint: text.hint,
          icon:
            type === 'EMPLOYEE' ? (
              <Avatar name={result.title} size="medium" />
            ) : (
              <Tile tone={type === 'LEAVE_REQUEST' || type === 'TIME_CORRECTION' ? 'warning' : 'plain'}>
                <Icon strokeWidth={1.75} />
              </Tile>
            ),
          badge:
            result.status && isBadgeStatus(result.status) ? (
              <StatusBadge status={result.status} />
            ) : undefined,
          trailing: arrow,
          select: () => openRecord(result),
        };
      }),
    );
    return [...recordOptions, ...local(filterSearchItems(localItems, typed))];
  })();

  const active = options[Math.min(activeIndex, options.length - 1)];
  const waiting = typed.length >= MIN_QUERY_LENGTH && (typed !== settled || records.isFetching);
  const noResults =
    typed !== '' &&
    options.length === 0 &&
    !waiting &&
    (typed.length < MIN_QUERY_LENGTH || records.isSuccess);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (options.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(
        (index) => (Math.min(index, options.length - 1) + step + options.length) % options.length,
      );
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      active.select();
    }
  };

  const sections = [...new Set(options.map((option) => option.section))];
  const heading = (section: Section) =>
    section === 'recent'
      ? t('search.recent')
      : section === 'pages'
        ? t('search.jumpTo')
        : section === 'actions'
          ? t('search.quickActions')
          : t(`search.groups.${section}`);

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
        {waiting ? (
          <span
            className="flex shrink-0 items-center gap-6 fga-caption text-admin-text-tertiary"
            role="status"
          >
            <Spinner />
            {t('search.searching')}
          </span>
        ) : typed ? (
          <span className="shrink-0 fga-caption text-admin-text-tertiary" aria-live="polite">
            {t('search.results', { count: options.length })}
          </span>
        ) : null}
      </div>

      {records.isError && searchable ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-12 border-b border-admin-border-default px-16 py-8 fga-body-default text-status-danger-text"
        >
          {t('search.failed')}
          <Button size="small" onClick={() => void records.refetch()}>
            {t('search.retry')}
          </Button>
        </div>
      ) : null}

      {noResults ? (
        <EmptyState
          live
          className="py-32"
          title={t('search.noResultsTitle', { query: typed })}
          actions={
            <>
              {includeArchived || typed.length < MIN_QUERY_LENGTH ? null : (
                <Button onClick={() => setIncludeArchived(true)}>{t('search.includeArchived')}</Button>
              )}
              <Button variant="ghost" onClick={() => setQuery('')}>
                {t('search.clear')}
              </Button>
            </>
          }
        >
          {includeArchived ? t('search.noResultsArchivedBody') : t('search.noResultsBody')}
        </EmptyState>
      ) : options.length > 0 ? (
        <div
          id={listId}
          role="listbox"
          aria-label={t('search.label')}
          className="min-h-0 overflow-y-auto py-6"
        >
          {sections.map((section) => (
            <div key={section} role="group" aria-labelledby={`${listId}-${section}`}>
              <p
                id={`${listId}-${section}`}
                className="px-16 pt-6 pb-4 fga-overline text-admin-text-tertiary"
              >
                {heading(section)}
              </p>
              {options
                .filter((option) => option.section === section)
                .map((option) => {
                  const selected = option.id === active?.id;
                  return (
                    <div
                      key={option.id}
                      id={`${listId}-${option.id}`}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => setActiveIndex(options.indexOf(option))}
                      onClick={option.select}
                      className={cn(
                        'mx-6 flex min-h-48 cursor-pointer items-center gap-12 rounded-control px-12 py-6',
                        selected && 'bg-status-neutral-subtle',
                      )}
                    >
                      {option.icon}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate fg-label-caption text-text-primary">
                          {option.title}
                        </span>
                        {option.hint ? (
                          <span className="block truncate fga-caption text-admin-text-tertiary">
                            {option.hint}
                          </span>
                        ) : null}
                      </span>
                      {option.badge}
                      {option.trailing}
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      ) : null}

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
