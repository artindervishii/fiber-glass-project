'use client';

import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDebounced } from '@/features/search/api';

/**
 * Filters, tabs and opened records live in the address (`?status=inactive&team=…`), so Back, reload and shared
 * links show the same view. `set` replaces the history entry; undefined or '' removes a parameter.
 */
export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const set = useCallback(
    (changes: Record<string, string | number | undefined>, options: { push?: boolean } = {}) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined || value === '') next.delete(key);
        else next.set(key, String(value));
      }
      const search = next.toString();
      const href = (search ? `${pathname}?${search}` : pathname) as Route;
      if (options.push) router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [params, pathname, router],
  );

  const get = useCallback((key: string) => params.get(key) ?? undefined, [params]);
  const getNumber = useCallback(
    (key: string, fallback: number) => {
      const value = Number(params.get(key));
      return Number.isInteger(value) && value >= 0 && params.has(key) ? value : fallback;
    },
    [params],
  );

  return { get, getNumber, set };
}

/**
 * A search field kept in the address: the field updates at once, the `q` parameter (and the page) once typing
 * pauses. Returns the text to show and the search the list should use.
 */
export function useSearchParam(
  params: ReturnType<typeof useQueryParams>,
  options: { key?: string; delay?: number; onChange?: () => void } = {},
) {
  const { key = 'q', delay = 250, onChange } = options;
  const applied = params.get(key) ?? '';
  const [text, setText] = useState(applied);
  const debounced = useDebounced(text.trim(), delay);
  const last = useRef(debounced);
  const setParams = params.set;
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });
  useEffect(() => {
    if (debounced === last.current) return;
    last.current = debounced;
    if (debounced === applied) return;
    changed.current?.();
    setParams({ [key]: debounced || undefined, page: undefined });
  }, [applied, debounced, key, setParams]);
  return { text, setText, applied };
}
