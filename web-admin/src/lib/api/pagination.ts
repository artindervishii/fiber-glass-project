/** The backend's page envelope: `{ items, page, size, totalItems, totalPages }` (page is zero-based). */
export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export type SortDirection = 'asc' | 'desc';

export interface SortState<F extends string = string> {
  field: F;
  direction: SortDirection;
}

export interface PageRequest<F extends string = string> {
  /** Zero-based. */
  page: number;
  size: number;
  sort?: SortState<F>;
}

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** Spring Data sort parameter: `lastName,asc`. */
export function toSortParam<F extends string>(sort: SortState<F> | undefined): string[] | undefined {
  return sort ? [`${sort.field},${sort.direction}`] : undefined;
}

export function fromSortParam<F extends string>(
  value: string | null | undefined,
  allowed: readonly F[],
): SortState<F> | undefined {
  if (!value) return undefined;
  const [field, direction = 'asc'] = value.split(',');
  if (!field || !allowed.includes(field as F)) return undefined;
  return { field: field as F, direction: direction === 'desc' ? 'desc' : 'asc' };
}

/** Query parameters for a list endpoint. */
export function pageParams<F extends string>(
  request: PageRequest<F>,
): { page: number; size: number; sort?: string[] } {
  const sort = toSortParam(request.sort);
  return { page: request.page, size: request.size, ...(sort ? { sort } : {}) };
}

/** "21–40 of 57" numbers for a page (1-based, inclusive); zeros when empty. */
export function pageRange(page: Pick<Page<unknown>, 'page' | 'size' | 'totalItems'>): {
  from: number;
  to: number;
  total: number;
} {
  if (page.totalItems === 0) return { from: 0, to: 0, total: 0 };
  const from = page.page * page.size + 1;
  return { from, to: Math.min(page.totalItems, from + page.size - 1), total: page.totalItems };
}

/** Clamps a requested page to the pages that exist (e.g. after a filter shrank the list). */
export function clampPage(page: number, totalPages: number): number {
  return Math.max(0, Math.min(page, Math.max(0, totalPages - 1)));
}

/**
 * Page buttons to show (1-based) for the current zero-based page: every page when they fit in `maxButtons`,
 * otherwise always `maxButtons` slots with the first and last page and 'gap' where pages are skipped.
 */
export function pageWindow(page: number, totalPages: number, maxButtons = 7): Array<number | 'gap'> {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (totalPages <= maxButtons) return range(1, totalPages);
  const current = Math.min(Math.max(page + 1, 1), totalPages);
  const edge = maxButtons - 2;
  const middle = maxButtons - 4;
  if (current <= edge - 1) return [...range(1, edge), 'gap', totalPages];
  if (current >= totalPages - edge + 2) return [1, 'gap', ...range(totalPages - edge + 1, totalPages)];
  const start = current - Math.floor(middle / 2);
  return [1, 'gap', ...range(start, start + middle - 1), 'gap', totalPages];
}
