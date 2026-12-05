'use client';

import {
  type CellData,
  type ColumnVisibilityState,
  columnVisibilityFeature,
  createColumnHelper,
  type OnChangeFn,
  type RowData,
  type RowSelectionState,
  rowSelectionFeature,
  rowSortingFeature,
  type SortingState,
  type TableFeatures,
  tableFeatures,
  type TableOptions,
  useTable,
} from '@tanstack/react-table';
import { ChevronDown, ChevronUp, ChevronsUpDown, Columns3, MoreHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useMemo } from 'react';
import { cn } from '@/lib/cn';
import type { Page, SortState } from '@/lib/api/pagination';
import { Button } from '../button/Button';
import { Spinner } from '../button/Spinner';
import { ErrorState } from '../feedback/States';
import { Skeleton } from '../feedback/Skeleton';
import { Checkbox } from '../form/Choice';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from '../overlay/Menu';
import { Pagination } from './Pagination';

/* eslint-disable @typescript-eslint/no-unused-vars -- the type parameters must repeat the original declaration for the interfaces to merge */
declare module '@tanstack/table-core' {
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    /** Numbers are right aligned. */
    align?: 'left' | 'right' | 'center';
    /** Name in the Columns menu when the header is not plain text. */
    label?: string;
    /** Extra classes for this column's cells and header (widths). */
    className?: string;
  }
}
/* eslint-enable @typescript-eslint/no-unused-vars */

/** Features every data table registers. Sorting and pagination run on the server. */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
});
export type DataTableFeatures = typeof dataTableFeatures;

/** Column helper for a data table of `T`; define columns at module scope or in useMemo. */
export function dataTableColumns<T extends RowData>() {
  return createColumnHelper<DataTableFeatures, T>();
}

type Options<T extends RowData> = TableOptions<DataTableFeatures, T>;
type Column<T extends RowData> = Options<T>['columns'][number];

const rowHeights = {
  default: 'h-table-row',
  timesheet: 'h-table-row-timesheet',
  compact: 'h-table-row-compact',
} as const;

export interface DataTableProps<T extends RowData> {
  /** Accessible name of the table ("Employees"). */
  label: string;
  columns: Options<T>['columns'];
  /** Rows of the current page; pass a stable empty array while loading. */
  data: Options<T>['data'];
  getRowId: (row: T) => string;
  status: 'pending' | 'error' | 'success';
  error?: unknown;
  onRetry?: () => void;
  /** Shown in the table frame when the page has no rows. */
  empty: ReactNode;
  /** Page metadata from the response; omit for tables that show everything. */
  page?: Pick<Page<unknown>, 'page' | 'size' | 'totalItems' | 'totalPages'>;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  itemsLabel?: (total: number) => string;
  sort?: SortState;
  onSortChange?: (sort: SortState | undefined) => void;
  /** Turn on the checkbox column. */
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  canSelectRow?: (row: T) => boolean;
  columnVisibility?: ColumnVisibilityState;
  onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>;
  /** Opens the record; the row is also reachable by keyboard. */
  onRowClick?: (row: T) => void;
  /** Secondary actions for the row's "…" menu (MenuItems). */
  rowActions?: (row: T) => ReactNode;
  /** The FilterBar above the header (search, filters, Columns, Export). */
  toolbar?: ReactNode;
  /** A BulkBar; it takes the toolbar's place while rows are selected. */
  bulkBar?: ReactNode;
  /**
   * From 1024 px the header sticks under the top bar while the page scrolls (default). Tables with more columns
   * than fit at 1024 px turn this off to keep horizontal scrolling at every width; below 1024 px every table
   * scrolls horizontally.
   */
  stickyHeader?: boolean;
  density?: keyof typeof rowHeights;
  /** Number of skeleton rows while loading. */
  loadingRows?: number;
  /** Busy text at the right of the filter bar ("Loading employees…"); defaults to "Loading…". */
  loadingLabel?: string;
  /** Another page or filter is loading while the current rows stay: shows the busy text too. */
  fetching?: boolean;
  className?: string;
}

/**
 * The data table: filter bar (or bulk bar while rows are selected), sticky 36 px header with sort indicators,
 * 40 px rows (36 compact; hover tint, selected navy tint), numbers right aligned with tabular digits, row click
 * opens the record, one "…" menu per row for its actions, and pagination. Skeleton rows while loading; the empty,
 * no-results and error states sit in the table frame.
 */
export function DataTable<T extends RowData>({
  label,
  columns,
  data,
  getRowId,
  status,
  error,
  onRetry,
  empty,
  page,
  onPageChange,
  onPageSizeChange,
  itemsLabel,
  sort,
  onSortChange,
  rowSelection,
  onRowSelectionChange,
  canSelectRow,
  columnVisibility,
  onColumnVisibilityChange,
  onRowClick,
  rowActions,
  toolbar,
  bulkBar,
  density = 'default',
  stickyHeader = true,
  loadingRows = 5,
  loadingLabel,
  fetching = false,
  className,
}: DataTableProps<T>) {
  const t = useTranslations('common.table');
  const tCommon = useTranslations('common');
  const selectable = rowSelection !== undefined && onRowSelectionChange !== undefined;

  const sorting = useMemo<SortingState>(
    () => (sort ? [{ id: sort.field, desc: sort.direction === 'desc' }] : []),
    [sort],
  );

  const allColumns = useMemo(() => {
    const helper = dataTableColumns<T>();
    const extra: Column<T>[] = [];
    if (selectable) {
      extra.push(
        helper.display({
          id: '__select',
          enableSorting: false,
          enableHiding: false,
          meta: { className: 'w-40' },
          header: ({ table }) => (
            <Checkbox
              aria-label={t('selectAll')}
              checked={
                table.getIsAllPageRowsSelected()
                  ? true
                  : table.getIsSomePageRowsSelected()
                    ? 'indeterminate'
                    : false
              }
              onCheckedChange={(value) => table.toggleAllPageRowsSelected(value)}
            />
          ),
          cell: ({ row }) => (
            <Checkbox
              aria-label={t('selectRow')}
              checked={row.getIsSelected()}
              disabled={!row.getCanSelect()}
              onCheckedChange={(value) => row.toggleSelected(value)}
            />
          ),
        }),
      );
    }
    const trailing: Column<T>[] = rowActions
      ? [
          helper.display({
            id: '__actions',
            enableSorting: false,
            enableHiding: false,
            meta: { className: 'w-48', align: 'right' },
            header: () => <span className="sr-only">{t('rowActions')}</span>,
            cell: ({ row }) => (
              <Menu>
                <MenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('rowActions')}
                    className="inline-flex size-control-small items-center justify-center rounded-control text-admin-text-tertiary outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring aria-expanded:bg-status-neutral-subtle aria-expanded:text-text-primary"
                  >
                    <MoreHorizontal aria-hidden className="size-16" strokeWidth={1.75} />
                  </button>
                </MenuTrigger>
                <MenuContent>{rowActions(row.original)}</MenuContent>
              </Menu>
            ),
          }),
        ]
      : [];
    return [...extra, ...columns, ...trailing];
  }, [columns, rowActions, selectable, t]);

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns,
    data,
    getRowId: (row) => getRowId(row),
    manualSorting: true,
    enableSortingRemoval: true,
    enableRowSelection: canSelectRow ? (row) => canSelectRow(row.original) : selectable,
    state: {
      sorting,
      ...(rowSelection ? { rowSelection } : {}),
      ...(columnVisibility ? { columnVisibility } : {}),
    },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      const first = next[0];
      onSortChange?.(first ? { field: first.id, direction: first.desc ? 'desc' : 'asc' } : undefined);
    },
    onRowSelectionChange,
    onColumnVisibilityChange,
  });

  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const selectedCount = rowSelection ? Object.values(rowSelection).filter(Boolean).length : 0;
  const showBulkBar = bulkBar !== undefined && selectedCount > 0;
  const rows = table.getRowModel().rows;
  const rowHeight = rowHeights[density];

  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onRowClick?.(row);
    }
  }

  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      {/* overflow-clip (not hidden) rounds the corners without making a scroll container, so the header can stick. */}
      <div className="min-w-0 overflow-clip rounded-card border border-admin-border-default bg-surface-default">
        {showBulkBar ? bulkBar : null}
        {toolbar && !showBulkBar ? (
          <div className="flex flex-wrap items-center gap-8 border-b border-admin-border-default px-12 py-12 tablet:px-16">
            {toolbar}
            <span
              role="status"
              className="ml-auto flex items-center gap-6 fga-caption text-admin-text-tertiary"
            >
              {status === 'pending' || fetching ? (
                <>
                  <Spinner />
                  {loadingLabel ?? tCommon('loading')}
                </>
              ) : null}
            </span>
          </div>
        ) : null}
        {/* relative: absolutely placed parts of cells (screen-reader text) stay inside the scroll area. */}
        <div className={cn('relative overflow-x-auto', stickyHeader && 'laptop:overflow-x-visible')}>
          <table
            aria-label={label}
            aria-busy={status === 'pending' || undefined}
            className="w-full border-collapse"
          >
            <thead
              className={cn(
                'z-10 bg-admin-surface-subtle',
                stickyHeader && 'laptop:sticky laptop:top-top-bar',
              )}
            >
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="h-table-row-compact border-b border-admin-border-default">
                  {group.headers.map((header) => {
                    const meta = header.column.columnDef.meta;
                    const sorted = header.column.getIsSorted();
                    const canSort = header.column.getCanSort() && onSortChange !== undefined;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                        }
                        className={cn(
                          'px-12 text-left fga-label whitespace-nowrap text-admin-text-tertiary first:pl-16 last:pr-16',
                          meta?.align === 'right' && 'text-right',
                          meta?.align === 'center' && 'text-center',
                          meta?.className,
                        )}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              'inline-flex items-center gap-4 rounded-cell outline-none hover:text-text-primary focus-visible:shadow-focus-ring',
                              sorted && 'text-text-primary',
                            )}
                          >
                            <table.FlexRender header={header} />
                            {sorted === 'asc' ? (
                              <ChevronUp aria-hidden className="size-12" strokeWidth={2} />
                            ) : sorted === 'desc' ? (
                              <ChevronDown aria-hidden className="size-12" strokeWidth={2} />
                            ) : (
                              <ChevronsUpDown
                                aria-hidden
                                className="size-12 text-text-disabled"
                                strokeWidth={2}
                              />
                            )}
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {status === 'pending' ? (
                Array.from({ length: loadingRows }, (_, index) => (
                  <tr
                    key={`loading-${index}`}
                    className={cn(rowHeight, 'border-b border-admin-border-default last:border-b-0')}
                  >
                    {table.getVisibleLeafColumns().map((column, columnIndex) => (
                      // The column's classes, as on real rows: a column hidden at this width stays hidden.
                      <td
                        key={column.id}
                        className={cn('px-12 first:pl-16 last:pr-16', column.columnDef.meta?.className)}
                      >
                        {columnIndex === (selectable ? 1 : 0) ? (
                          <span className="flex items-center gap-8">
                            <Skeleton round className="size-24 shrink-0" />
                            <Skeleton className="h-12 w-2/3" />
                          </span>
                        ) : column.id.startsWith('__') ? null : (
                          <Skeleton className="h-12 w-2/3" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              ) : status === 'error' ? (
                <tr>
                  <td colSpan={visibleColumnCount}>
                    <ErrorState error={error} onRetry={onRetry} title={t('errorTitle')} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumnCount}>{empty}</td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={
                      onRowClick
                        ? (event) => {
                            if (
                              (event.target as HTMLElement).closest(
                                'button, a, input, [role="checkbox"], [role="menuitem"]',
                              )
                            )
                              return;
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                    onKeyDown={onRowClick ? (event) => onRowKeyDown(event, row.original) : undefined}
                    className={cn(
                      rowHeight,
                      'border-b border-admin-border-default outline-none last:border-b-0 hover:bg-admin-surface-subtle',
                      'focus-visible:bg-admin-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
                      'data-[state=selected]:bg-accent-subtle data-[state=selected]:hover:bg-accent-subtle',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-12 fga-body-default text-text-primary first:pl-16 last:pr-16',
                            meta?.align === 'right' && 'text-right tabular-nums',
                            meta?.align === 'center' && 'text-center',
                            meta?.className,
                          )}
                        >
                          <table.FlexRender cell={cell} />
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {page && onPageChange && status === 'success' && page.totalItems > 0 ? (
          <Pagination
            page={page}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            itemsLabel={itemsLabel}
            className="border-t border-admin-border-default"
          />
        ) : null}
      </div>
    </div>
  );
}

export interface ColumnsMenuProps {
  columns: readonly { id: string; label: string; canHide?: boolean }[];
  visibility: ColumnVisibilityState;
  onVisibilityChange: (visibility: ColumnVisibilityState) => void;
  onReset: () => void;
}

/** "Columns" button with a checklist of hideable columns and "Reset to default". */
export function ColumnsMenu({ columns, visibility, onVisibilityChange, onReset }: ColumnsMenuProps) {
  const t = useTranslations('common.table');
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button icon={<Columns3 strokeWidth={1.75} />}>{t('columns')}</Button>
      </MenuTrigger>
      <MenuContent label={t('columns')}>
        <MenuLabel>{t('columns')}</MenuLabel>
        {columns
          .filter((column) => column.canHide !== false)
          .map((column) => (
            <MenuCheckboxItem
              key={column.id}
              checked={visibility[column.id] !== false}
              onCheckedChange={(checked) => onVisibilityChange({ ...visibility, [column.id]: checked })}
            >
              {column.label}
            </MenuCheckboxItem>
          ))}
        <MenuSeparator />
        <MenuItem onSelect={onReset}>{t('resetColumns')}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
