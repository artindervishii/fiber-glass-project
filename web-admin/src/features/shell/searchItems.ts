import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';

export interface SearchItem {
  id: string;
  section: 'pages' | 'actions';
  label: string;
  hint: string;
  href: Route;
  icon: LucideIcon;
}

/** Lower case without accents, so "urlaubs" finds "Urlaubsverwaltung" and "cilesimet" finds "Cilësimet". */
export function normalizeQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();
}

/** Items whose label or hint contains every word of the query; all items for an empty query. */
export function filterSearchItems(items: readonly SearchItem[], query: string): SearchItem[] {
  const words = normalizeQuery(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((item) => {
    const text = normalizeQuery(`${item.label} ${item.hint}`);
    return words.every((word) => text.includes(word));
  });
}
