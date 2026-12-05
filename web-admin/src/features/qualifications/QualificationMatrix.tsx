'use client';

import { Grid3x3, Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState, NoResults } from '@/components/feedback/States';
import { Checkbox } from '@/components/form/Choice';
import { Dialog } from '@/components/overlay/Dialog';
import { PersonCell } from '@/components/table/cells';
import { FilterBar } from '@/components/table/FilterBar';
import { Pagination } from '@/components/table/Pagination';
import { useQueryParams, useSearchParam } from '@/features/employees/useQueryParams';
import { dayDate } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import {
  type Qualification,
  type QualificationMatrixCell,
  type QualificationMatrixRow,
  QUALIFICATION_STATUSES,
  useEmployeeQualifications,
  useQualificationMatrix,
} from './api';
import { QualificationDialog } from './QualificationDialog';
import { QualificationStatusMark } from './parts';

type Opened =
  | { kind: 'record'; employeeId: string; qualificationId: string }
  | { kind: 'new'; employee: { id: string; name: string; employeeNumber: string }; typeId: string };

/**
 * Qualifications › Matrix: employees down, qualification types across. A cell is the record with the latest
 * expiry (status mark and month of expiry) or "–" without one. The frame scrolls both ways with the names and
 * the type headings kept in view.
 */
export function QualificationMatrix() {
  const t = useTranslations('qualifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const canManage = can('qualifications.manage');
  const params = useQueryParams();
  const teamId = params.get('team');
  const allTypes = params.get('types') === 'all';
  const search = useSearchParam(params);
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const setFilter = (changes: Record<string, string | number | undefined>) =>
    params.set({ ...changes, page: undefined });
  const matrix = useQualificationMatrix({ teamId, q: search.applied || undefined, allTypes, page, size });
  const [opened, setOpened] = useState<Opened>();

  if (matrix.error instanceof ApiError && matrix.error.status === 403) {
    return <PermissionDenied area={tNav('qualifications')}>{t('denied')}</PermissionDenied>;
  }

  const filtered = Boolean(teamId || search.applied);
  const clearFilters = () => {
    search.setText('');
    setFilter({ team: undefined, q: undefined });
  };
  const data = matrix.data;

  let body;
  if (matrix.status === 'pending') {
    body = (
      <div role="status" aria-label={t('loading')} className="flex flex-col gap-12 p-16">
        {Array.from({ length: 6 }, (_, row) => (
          <Skeleton key={row} className="h-24 w-full" />
        ))}
      </div>
    );
  } else if (matrix.status === 'error') {
    body = (
      <ErrorState
        error={matrix.error}
        title={t('matrix.failed')}
        onRetry={() => void matrix.refetch()}
        retrying={matrix.isRefetching}
      />
    );
  } else if (data && (data.items.length === 0 || data.types.length === 0)) {
    body = filtered ? (
      <NoResults onClear={clearFilters}>{t('emptyFiltered')}</NoResults>
    ) : (
      <EmptyState icon={<Grid3x3 strokeWidth={1.75} />} title={t('matrix.emptyTitle')}>
        {data.types.length === 0 && !allTypes ? t('matrix.emptyNoRecords') : t('matrix.emptyBody')}
      </EmptyState>
    );
  } else if (data) {
    body = (
      <MatrixTable
        rows={data.items}
        types={data.types}
        canAdd={canManage}
        onOpen={(row, cell) =>
          setOpened({ kind: 'record', employeeId: row.employee.id, qualificationId: cell.qualificationId })
        }
        onAdd={(row, typeId) =>
          setOpened({
            kind: 'new',
            employee: {
              id: row.employee.id,
              name: row.employee.displayName,
              employeeNumber: row.employee.employeeNumber,
            },
            typeId,
          })
        }
      />
    );
  }

  return (
    <Card flush>
      <div className="flex flex-col gap-8 border-b border-admin-border-default px-12 py-12 tablet:px-16">
        <FilterBar
          search={{ value: search.text, onValueChange: search.setText, label: t('filters.searchEmployee') }}
          filters={
            <>
              <TeamFilter value={teamId} onChange={(next) => setFilter({ team: next })} />
              <Checkbox
                checked={allTypes}
                onCheckedChange={(checked) => setFilter({ types: checked ? 'all' : undefined })}
                label={t('matrix.allTypes')}
              />
            </>
          }
          onClearAll={filtered ? clearFilters : undefined}
        />
        <Legend />
      </div>
      {body}
      {data && matrix.status === 'success' && data.totalItems > 0 && data.types.length > 0 ? (
        <Pagination
          page={data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
          itemsLabel={(total) => t('matrix.employees', { count: total })}
          className="border-t border-admin-border-default"
        />
      ) : null}
      {opened?.kind === 'record' ? (
        <OpenRecord
          employeeId={opened.employeeId}
          qualificationId={opened.qualificationId}
          onClose={() => setOpened(undefined)}
        />
      ) : null}
      {opened?.kind === 'new' ? (
        <QualificationDialog
          open
          onOpenChange={(next) => (next ? undefined : setOpened(undefined))}
          preset={{
            employee: {
              id: opened.employee.id,
              name: opened.employee.name,
              employeeNumber: opened.employee.employeeNumber,
            },
            typeId: opened.typeId,
          }}
        />
      ) : null}
    </Card>
  );
}

function Legend() {
  const t = useTranslations('qualifications');
  return (
    <ul aria-label={t('matrix.legend')} className="flex flex-wrap items-center gap-x-16 gap-y-4">
      {QUALIFICATION_STATUSES.map((status) => (
        <li key={status} className="fga-caption">
          <QualificationStatusMark status={status} className="fga-caption text-admin-text-secondary" />
        </li>
      ))}
      <li className="fga-caption text-admin-text-secondary">
        <span aria-hidden className="pr-6">
          –
        </span>
        {t('matrix.noRecord')}
      </li>
    </ul>
  );
}

function MatrixTable({
  rows,
  types,
  canAdd,
  onOpen,
  onAdd,
}: {
  rows: QualificationMatrixRow[];
  types: { id: string; name: string }[];
  canAdd: boolean;
  onOpen: (row: QualificationMatrixRow, cell: QualificationMatrixCell) => void;
  onAdd: (row: QualificationMatrixRow, typeId: string) => void;
}) {
  const t = useTranslations('qualifications');
  const format = useFormatter();
  const month = (iso: string) =>
    format.dateTime(dayDate(iso), { month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  const longDate = (iso: string) =>
    format.dateTime(dayDate(iso), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div
      role="region"
      aria-label={t('matrix.label')}
      // Scrolls inside its frame both ways, so the sticky names and headings stay in view on any width.
      tabIndex={0}
      className="relative max-h-[70dvh] overflow-auto outline-none focus-visible:shadow-focus-ring"
    >
      <table className="border-separate border-spacing-0" aria-label={t('matrix.label')}>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky top-0 left-0 z-30 h-table-row-compact min-w-[12rem] border-r border-b border-admin-border-default bg-admin-surface-subtle px-12 text-left fga-label whitespace-nowrap text-admin-text-tertiary tablet:min-w-[15rem] tablet:pl-16"
            >
              {t('columns.employee')}
            </th>
            {types.map((type) => (
              <th
                key={type.id}
                scope="col"
                title={type.name}
                className="sticky top-0 z-20 h-table-row-compact w-120 min-w-120 border-b border-admin-border-default bg-admin-surface-subtle px-12 py-6 text-left align-bottom fga-label text-admin-text-tertiary"
              >
                <span className="line-clamp-2 break-words">{type.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const cells = new Map(row.cells.map((cell) => [cell.typeId, cell]));
            return (
              <tr key={row.employee.id} className="group/row">
                <th
                  scope="row"
                  className="sticky left-0 z-10 h-table-row max-w-[12rem] min-w-[12rem] border-r border-b border-admin-border-default bg-surface-default px-12 text-left font-normal group-last/row:border-b-0 tablet:max-w-[15rem] tablet:min-w-[15rem] tablet:pl-16"
                >
                  <PersonCell
                    name={row.employee.displayName}
                    secondary={[row.employee.employeeNumber, row.team?.name].filter(Boolean).join(' · ')}
                  />
                </th>
                {types.map((type) => {
                  const cell = cells.get(type.id);
                  const who = row.employee.displayName;
                  const cellClasses = cn(
                    'flex h-full w-full items-center px-12 text-left outline-none',
                    'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
                  );
                  return (
                    <td
                      key={type.id}
                      className="h-table-row border-b border-admin-border-default p-0 group-last/row:border-b-0"
                    >
                      {cell ? (
                        <button
                          type="button"
                          onClick={() => onOpen(row, cell)}
                          aria-label={t('matrix.cellLabel', {
                            name: who,
                            type: type.name,
                            status: t(`status.${cell.status}`),
                            expiry: cell.expiresOn ? longDate(cell.expiresOn) : t('noExpiry'),
                          })}
                          className={cn(cellClasses, 'hover:bg-admin-surface-subtle')}
                        >
                          <QualificationStatusMark status={cell.status} className="tabular-nums">
                            {cell.expiresOn ? month(cell.expiresOn) : t('matrix.noExpiryShort')}
                          </QualificationStatusMark>
                        </button>
                      ) : canAdd ? (
                        <button
                          type="button"
                          onClick={() => onAdd(row, type.id)}
                          aria-label={t('matrix.addLabel', { name: who, type: type.name })}
                          className={cn(
                            cellClasses,
                            'group/cell gap-4 text-admin-text-tertiary hover:bg-admin-surface-subtle',
                          )}
                        >
                          <span aria-hidden>–</span>
                          <Plus
                            aria-hidden
                            className="size-12 opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100"
                            strokeWidth={2}
                          />
                        </button>
                      ) : (
                        <span className="flex h-full items-center px-12 text-admin-text-tertiary">
                          <span aria-hidden>–</span>
                          <span className="sr-only">{t('matrix.noRecordFor', { type: type.name })}</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A record opened from the matrix: the employee's records are read and the one in the cell is shown. */
function OpenRecord({
  employeeId,
  qualificationId,
  onClose,
}: {
  employeeId: string;
  qualificationId: string;
  onClose: () => void;
}) {
  const t = useTranslations('qualifications');
  const records = useEmployeeQualifications(employeeId);
  const record: Qualification | undefined = records.data?.find((item) => item.id === qualificationId);
  if (records.isError) {
    return (
      <QualificationLoadFailed
        error={records.error}
        onRetry={() => void records.refetch()}
        onClose={onClose}
      />
    );
  }
  if (!record) {
    return records.isPending ? (
      <span role="status" className="sr-only">
        {t('loading')}
      </span>
    ) : (
      <QualificationLoadFailed onClose={onClose} />
    );
  }
  return (
    <QualificationDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      record={record}
      onReload={() => records.refetch()}
    />
  );
}

function QualificationLoadFailed({
  error,
  onRetry,
  onClose,
}: {
  error?: unknown;
  onRetry?: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('qualifications');
  return (
    <ConfirmLike title={t('matrix.openFailed')} onClose={onClose}>
      {error ? <ErrorState error={error} onRetry={onRetry} /> : <p>{t('matrix.recordGone')}</p>}
    </ConfirmLike>
  );
}

function ConfirmLike({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('qualifications.dialog');
  return (
    <Dialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={title}
      footer={<Button onClick={onClose}>{t('close')}</Button>}
    >
      {children}
    </Dialog>
  );
}
