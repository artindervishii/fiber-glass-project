'use client';

import { Award, Download, Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/overlay/Menu';
import { TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { documentContentUrl } from '@/features/employees/api';
import { ChoiceFilter } from '@/features/employees/ChoiceFilter';
import { useQueryParams, useSearchParam } from '@/features/employees/useQueryParams';
import { useFormat } from '@/features/reports/format';
import { downloadThroughBff, TeamFilter } from '@/features/reports/lookups';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { DEFAULT_PAGE_SIZE, fromSortParam } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  DEFAULT_QUALIFICATION_SORT,
  exportPath,
  type Qualification,
  QUALIFICATION_SORT_FIELDS,
  QUALIFICATION_STATUSES,
  useQualifications,
  useQualificationSummary,
  useQualificationTypes,
} from './api';
import { DeleteQualificationDialog, QualificationDialog } from './QualificationDialog';
import { ExpiryCell, NarrowRecordLines, QualificationName, StatusCell } from './parts';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** Qualifications › Overview: the counts in scope and every record, soonest expiry first. */
export function QualificationsOverview() {
  const t = useTranslations('qualifications');
  const tNav = useTranslations('shell.nav');
  const format = useFormat();
  const can = useCan();
  const canManage = can('qualifications.manage');
  const canOpenCertificates = can('documents.medical.read', 'TEAM');
  // Filters, page and sort live in the address, so Back, reload and links from the dashboard keep them.
  const params = useQueryParams();
  const status = oneOf(params.get('status'), QUALIFICATION_STATUSES);
  const teamId = params.get('team');
  const typeId = params.get('type');
  const search = useSearchParam(params);
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const sort = fromSortParam(params.get('sort'), QUALIFICATION_SORT_FIELDS) ?? DEFAULT_QUALIFICATION_SORT;
  const setFilter = (changes: Record<string, string | number | undefined>) =>
    params.set({ ...changes, page: undefined });
  const filters = { teamId, typeId, status, q: search.applied || undefined };

  const summary = useQualificationSummary(teamId);
  const types = useQualificationTypes(true);
  const list = useQualifications({ ...filters, page, size, sort });
  const [open, setOpen] = useState<Qualification>();
  const [removing, setRemoving] = useState<Qualification>();

  const filtered = Boolean(teamId || typeId || status || search.applied);
  const clearFilters = () => {
    search.setText('');
    setFilter({ team: undefined, type: undefined, status: undefined, q: undefined });
  };

  const columns = useMemo(() => {
    const helper = dataTableColumns<Qualification>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('columns.employee'),
        enableSorting: true,
        // On phones this cell also names the qualification and its status (their columns are hidden there).
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-8">
            <Avatar name={row.original.employee.displayName} className="max-tablet:hidden" />
            <div className="min-w-0">
              <p className="fga-body-strong text-text-primary tablet:truncate">
                {row.original.employee.displayName}
              </p>
              <p className="truncate fga-caption text-admin-text-tertiary max-tablet:hidden">
                {row.original.employee.employeeNumber}
              </p>
              <NarrowRecordLines record={row.original} />
            </div>
          </div>
        ),
      }),
      helper.display({
        id: 'type',
        header: t('columns.qualification'),
        enableSorting: true,
        cell: ({ row }) => (
          <TwoLineCell
            primary={<QualificationName record={row.original} />}
            secondary={row.original.certificateNumber ?? row.original.issuer}
          />
        ),
        meta: { className: 'hidden tablet:table-cell max-w-0 w-[28%]' },
      }),
      helper.display({
        id: 'issuedOn',
        header: t('columns.issued'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">{format.date(row.original.issuedOn)}</span>
        ),
        meta: { className: 'hidden desktop:table-cell' },
      }),
      helper.display({
        id: 'expiresOn',
        header: t('columns.expires'),
        enableSorting: true,
        cell: ({ row }) => <ExpiryCell record={row.original} />,
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => <StatusCell record={row.original} />,
        meta: { className: 'hidden tablet:table-cell' },
      }),
    ]);
  }, [format, t]);

  const rowActions = useCallback(
    (row: Qualification) => (
      <>
        <MenuItem icon={<Pencil strokeWidth={1.75} />} onSelect={() => setOpen(row)}>
          {canManage ? t('actions.edit') : t('actions.view')}
        </MenuItem>
        {row.documentId && canOpenCertificates ? (
          <MenuItem
            icon={<Download strokeWidth={1.75} />}
            onSelect={() => window.open(documentContentUrl(row.documentId ?? ''), '_blank', 'noopener')}
          >
            {t('dialog.openCertificate')}
          </MenuItem>
        ) : null}
        {canManage ? (
          <MenuItem danger icon={<Trash2 strokeWidth={1.75} />} onSelect={() => setRemoving(row)}>
            {t('actions.delete')}
          </MenuItem>
        ) : null}
      </>
    ),
    [canManage, canOpenCertificates, t],
  );

  if (list.error instanceof ApiError && list.error.status === 403) {
    return <PermissionDenied area={tNav('qualifications')}>{t('denied')}</PermissionDenied>;
  }

  const s = summary.data;
  const tile = (value: number | undefined) => (value === undefined ? '–' : format.number(value));
  return (
    <div className="flex min-w-0 flex-col gap-16">
      {summary.isError ? null : (
        <div className="grid grid-cols-2 gap-12 laptop:grid-cols-4">
          <StatCard
            label={t('summary.valid')}
            value={tile(s?.valid)}
            loading={summary.isPending}
            dotClassName="bg-status-success"
          />
          <StatCard
            label={t('summary.expiringSoon')}
            value={tile(s?.expiringSoon)}
            loading={summary.isPending}
            dotClassName="bg-status-warning"
            caption={t('summary.expiringSoonCaption')}
          />
          <StatCard
            label={t('summary.expired')}
            value={tile(s?.expired)}
            loading={summary.isPending}
            dotClassName="bg-status-danger"
          />
          <StatCard
            label={t('summary.employeesWithIssues')}
            value={tile(s?.employeesWithIssues)}
            loading={summary.isPending}
            caption={t('summary.employeesWithIssuesCaption')}
          />
        </div>
      )}
      <Card flush>
        <DataTable
          label={t('title')}
          toolbar={
            <FilterBar
              search={{ value: search.text, onValueChange: search.setText, label: t('filters.search') }}
              filters={
                <>
                  <TeamFilter value={teamId} onChange={(next) => setFilter({ team: next })} />
                  <ChoiceFilter
                    label={t('filters.type')}
                    value={typeId}
                    loading={types.isPending}
                    failed={types.isError}
                    options={(types.data ?? []).map((type) => ({
                      value: type.id,
                      label: type.name,
                      hint: type.active ? undefined : t('inactive'),
                    }))}
                    onChange={(next) => setFilter({ type: next })}
                  />
                  <ChoiceFilter
                    label={t('filters.status')}
                    value={status}
                    options={QUALIFICATION_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
                    onChange={(next) => setFilter({ status: next })}
                  />
                </>
              }
              onClearAll={filtered ? clearFilters : undefined}
              actions={
                canManage || can('qualifications.read', 'ALL') ? <ExportMenu filters={filters} /> : undefined
              }
            />
          }
          columns={columns}
          data={list.data?.items ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={list.status}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={setOpen}
          rowActions={rowActions}
          sort={sort}
          onSortChange={(next) => {
            const field = oneOf(next?.field, QUALIFICATION_SORT_FIELDS);
            const chosen = field && next ? `${field},${next.direction}` : undefined;
            const fallback = `${DEFAULT_QUALIFICATION_SORT.field},${DEFAULT_QUALIFICATION_SORT.direction}`;
            setFilter({ sort: chosen === fallback ? undefined : chosen });
          }}
          page={list.data}
          onPageChange={(next) => params.set({ page: next || undefined })}
          onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
          itemsLabel={(total) => t('items', { count: total })}
          loadingLabel={t('loading')}
          fetching={list.isFetching && list.isPlaceholderData}
          empty={
            filtered ? (
              <NoResults onClear={clearFilters}>{t('emptyFiltered')}</NoResults>
            ) : (
              <EmptyState icon={<Award strokeWidth={1.75} />} title={t('empty.title')}>
                {canManage ? t('empty.bodyManage') : t('empty.body')}
              </EmptyState>
            )
          }
        />
      </Card>
      <QualificationDialog
        key={open?.id}
        open={Boolean(open)}
        onOpenChange={(next) => (next ? undefined : setOpen(undefined))}
        record={open}
        onReload={() => list.refetch()}
      />
      {removing ? (
        <DeleteQualificationDialog record={removing} onClose={() => setRemoving(undefined)} />
      ) : null}
    </div>
  );
}

/** Download the list with its current filters as CSV or Excel, through the dashboard server. */
export function ExportMenu({ filters }: { filters: Parameters<typeof exportPath>[1] }) {
  const t = useTranslations('qualifications.export');
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const download = (format: 'CSV' | 'XLSX') => {
    setBusy(true);
    downloadThroughBff(exportPath(format, filters), `qualifications.${format.toLowerCase()}`)
      .catch((error: unknown) => notify.error(t('failed', { reason: errorMessage(error) })))
      .finally(() => setBusy(false));
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button icon={<Download strokeWidth={1.75} />} loading={busy}>
          {t('label')}
        </Button>
      </MenuTrigger>
      <MenuContent align="end" label={t('label')}>
        <MenuItem onSelect={() => download('CSV')}>{t('csv')}</MenuItem>
        <MenuItem onSelect={() => download('XLSX')}>{t('xlsx')}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
