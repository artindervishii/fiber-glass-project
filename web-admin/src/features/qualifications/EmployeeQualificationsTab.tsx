'use client';

import { Award, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { EmptyState } from '@/components/feedback/States';
import { MenuItem } from '@/components/overlay/Menu';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { documentContentUrl } from '@/features/employees/api';
import { useProfileEmployee } from '@/features/employees/profile/ProfileContext';
import { useQueryParams } from '@/features/employees/useQueryParams';
import { useFormat } from '@/features/reports/format';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { type Qualification, useEmployeeQualifications } from './api';
import { DeleteQualificationDialog, QualificationDialog } from './QualificationDialog';
import { ExpiryCell, StatusCell } from './parts';

/** A stable empty list while the records load: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

/**
 * The employee profile's Qualifications tab: the employee's records, with the same actions as the overview.
 * `?record=<id>` (the link of an expiry alert) opens that record.
 */
export function EmployeeQualificationsTab() {
  const t = useTranslations('qualifications');
  const tTabs = useTranslations('employees.profile.tabs');
  const format = useFormat();
  const employee = useProfileEmployee();
  const can = useCan();
  const canManage = can('qualifications.manage');
  const canOpenCertificates = can('documents.medical.read', 'TEAM');
  const allowed = can('qualifications.read', 'TEAM') || canManage;
  const records = useEmployeeQualifications(allowed ? employee.id : undefined);
  const [open, setOpen] = useState<Qualification>();
  const params = useQueryParams();
  const linkedId = params.get('record');
  const shown = open ?? (linkedId ? records.data?.find((record) => record.id === linkedId) : undefined);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Qualification>();

  const columns = useMemo(() => {
    const helper = dataTableColumns<Qualification>();
    return helper.columns([
      helper.display({
        id: 'type',
        header: t('columns.qualification'),
        // On phones the name and details wrap, and the status sits under them (its column is hidden there).
        cell: ({ row }) => {
          const details = [row.original.certificateNumber, row.original.issuer].filter(Boolean).join(' · ');
          return (
            <div className="min-w-0">
              <p className="fga-body-strong text-text-primary tablet:truncate">{row.original.type.name}</p>
              {details ? (
                <p className="fga-caption text-admin-text-tertiary tablet:truncate">{details}</p>
              ) : null}
              <div className="mt-2 tablet:hidden">
                <StatusCell record={row.original} />
              </div>
            </div>
          );
        },
        meta: { className: 'tablet:max-w-0 tablet:w-[36%]' },
      }),
      helper.display({
        id: 'issuedOn',
        header: t('columns.issued'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">{format.date(row.original.issuedOn)}</span>
        ),
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.display({
        id: 'expiresOn',
        header: t('columns.expires'),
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

  if (!allowed || (records.error instanceof ApiError && records.error.status === 403)) {
    return <PermissionDenied area={tTabs('qualifications')} headingLevel="h2" />;
  }

  return (
    <>
      <Card
        title={t('profile.title')}
        description={t('profile.description')}
        actions={
          canManage && employee.active ? (
            <Button size="small" icon={<Plus strokeWidth={1.75} />} onClick={() => setAdding(true)}>
              {t('actions.addQualification')}
            </Button>
          ) : null
        }
        flush
      >
        <DataTable
          label={t('profile.title')}
          columns={columns}
          data={records.data ?? NO_ROWS}
          getRowId={(row) => row.id}
          status={records.status}
          error={records.error}
          onRetry={() => void records.refetch()}
          onRowClick={setOpen}
          rowActions={rowActions}
          stickyHeader={false}
          loadingLabel={t('loading')}
          empty={
            <EmptyState icon={<Award strokeWidth={1.75} />} title={t('profile.emptyTitle')}>
              {t('profile.emptyBody', { name: employee.displayName })}
            </EmptyState>
          }
        />
      </Card>
      <QualificationDialog
        key={shown?.id}
        open={Boolean(shown)}
        onOpenChange={(next) => {
          if (next) return;
          setOpen(undefined);
          if (linkedId) params.set({ record: undefined });
        }}
        record={shown}
        onReload={() => records.refetch()}
      />
      <QualificationDialog
        open={adding}
        onOpenChange={setAdding}
        preset={{
          employee: { id: employee.id, name: employee.displayName, employeeNumber: employee.employeeNumber },
        }}
      />
      {removing ? (
        <DeleteQualificationDialog record={removing} onClose={() => setRemoving(undefined)} />
      ) : null}
    </>
  );
}
