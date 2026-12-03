'use client';

import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import type { Crumb } from '@/components/navigation/Breadcrumbs';

export interface PageMetaValue {
  /** Levels below the section, e.g. the employee's name on a profile page. */
  crumbs: readonly Crumb[];
  /** Short title for the tablet and phone top bar; defaults to the last crumb or the section name. */
  title?: string;
}

interface PageMetaContextValue {
  meta: PageMetaValue | null;
  setMeta: (meta: PageMetaValue | null) => void;
}

const PageMetaContext = createContext<PageMetaContextValue | null>(null);

export function PageMetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<PageMetaValue | null>(null);
  const value = useMemo(() => ({ meta, setMeta }), [meta]);
  return <PageMetaContext.Provider value={value}>{children}</PageMetaContext.Provider>;
}

export function usePageMeta(): PageMetaValue | null {
  return useContext(PageMetaContext)?.meta ?? null;
}

/**
 * Names a page below a section for the breadcrumbs and the compact top bar:
 * `<PageCrumbs crumbs={[{ label: employee.displayName }]} />`. The section crumbs come from the navigation.
 */
export function PageCrumbs({ crumbs, title }: { crumbs: readonly Crumb[]; title?: string }) {
  const context = useContext(PageMetaContext);
  const setMeta = context?.setMeta;
  const key = JSON.stringify({ crumbs, title });
  useEffect(() => {
    if (!setMeta) return undefined;
    const parsed = JSON.parse(key) as PageMetaValue;
    setMeta(parsed);
    return () => setMeta(null);
  }, [key, setMeta]);
  return null;
}
