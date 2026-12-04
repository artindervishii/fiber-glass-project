'use client';

import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CalendarX,
  ClipboardList,
  Clock,
  Coffee,
  FileText,
  FolderOpen,
  Map,
  Sheet,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { Badge } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { TabLinks } from '@/components/navigation/Tabs';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { EmptyValue, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FailureBanner } from '@/features/notifications/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { recordRoutes } from '@/lib/routes/records';
import {
  type ReportDefinition,
  type ReportKey,
  type ReportTemplate,
  useDefinitions,
  useDeleteTemplate,
  useExportCount,
  useScheduleCount,
  useTemplates,
} from './api';
import { useFormat } from './format';
import { useReportText } from './reportText';
import { FORMATS, settingsOfTemplate, slugOf } from './reportView';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

export const REPORT_ICONS: Record<ReportKey, LucideIcon> = {
  TIMESHEET_SUMMARY: ClipboardList,
  ATTENDANCE_SESSIONS: Clock,
  LEAVE_REQUESTS: CalendarRange,
  LEAVE_BALANCES: CalendarCheck,
  WORKING_HOURS: Sheet,
  OVERTIME: TrendingUp,
  BREAK_DURATIONS: Coffee,
  MONTHLY_TIMESHEETS: CalendarDays,
  ABSENCES: CalendarX,
  TEAM_HOURS: Users,
  PROJECT_HOURS: Map,
  PAYROLL_PREPARATION: FileText,
};

export type ReportsTab = 'reports' | 'exports' | 'schedules';

/** The section's header and its three tabs: reports, export history and scheduled exports. */
export function ReportsShell({
  tab,
  actions,
  children,
}: {
  tab: ReportsTab;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('reports');
  const exports = useExportCount();
  const schedules = useScheduleCount();
  return (
    <PageBody>
      <PageHeader title={t('title')} description={t('subtitle')} actions={actions} />
      <TabLinks
        aria-label={t('tabs.label')}
        items={[
          { href: '/reports' as Route, label: t('tabs.reports'), active: tab === 'reports' },
          {
            href: recordRoutes.exportHistory() as Route,
            label: t('tabs.exports'),
            count: exports.data || undefined,
            active: tab === 'exports',
          },
          {
            href: '/reports/schedules' as Route,
            label: t('tabs.schedules'),
            count: schedules.data || undefined,
            active: tab === 'schedules',
          },
        ]}
      />
      {children}
    </PageBody>
  );
}

/** Shown when the backend refuses the catalog: the account may run no report. */
export function ReportsDenied() {
  const t = useTranslations('reports');
  const tNav = useTranslations('shell.nav');
  return (
    <PageBody>
      <PageHeader title={t('title')} />
      <PermissionDenied area={tNav('reports')}>{t('denied')}</PermissionDenied>
    </PageBody>
  );
}

export function ReportCatalog() {
  const t = useTranslations('reports');
  const router = useRouter();
  const format = useFormat();
  const text = useReportText();
  const definitions = useDefinitions();

  const columns = useMemo(() => {
    const helper = dataTableColumns<ReportDefinition>();
    return helper.columns([
      helper.display({
        id: 'report',
        header: t('catalog.columns.report'),
        cell: ({ row }) => {
          const Icon = REPORT_ICONS[row.original.key];
          return (
            <span className="flex min-w-0 items-start gap-12">
              <Icon
                aria-hidden
                strokeWidth={1.75}
                className="mt-2 size-16 shrink-0 text-admin-text-tertiary"
              />
              <TwoLineCell
                primary={<span className="fga-body-strong">{text.name(row.original.key)}</span>}
                secondary={text.description(row.original.key)}
              />
            </span>
          );
        },
        meta: { className: 'max-w-0 w-[48%]' },
      }),
      helper.display({
        id: 'use',
        header: t('catalog.columns.use'),
        cell: ({ row }) => text.use(row.original.key),
        meta: { className: 'hidden laptop:table-cell' },
      }),
      helper.display({
        id: 'formats',
        header: t('catalog.columns.formats'),
        cell: ({ row }) => (
          <span className="flex gap-4">
            {FORMATS.filter((value) => row.original.formats.includes(value)).map((value) => (
              <Badge key={value} tone="neutral">
                {text.formatName(value)}
              </Badge>
            ))}
          </span>
        ),
        meta: { className: 'hidden desktop:table-cell' },
      }),
      helper.display({
        id: 'lastExport',
        header: t('catalog.columns.lastExport'),
        cell: ({ row }) =>
          row.original.lastExportedAt ? (
            <span className="whitespace-nowrap tabular-nums">
              {format.moment(row.original.lastExportedAt)}
            </span>
          ) : (
            <EmptyValue label={t('catalog.never')} />
          ),
        meta: { className: 'hidden tablet:table-cell' },
      }),
      helper.display({
        id: 'configure',
        header: () => <span className="sr-only">{t('catalog.columns.action')}</span>,
        cell: ({ row }) => (
          <Button asChild variant="outline" size="small">
            <Link
              href={`/reports/${slugOf(row.original.key)}` as Route}
              aria-label={t('catalog.configureReport', { report: text.name(row.original.key) })}
            >
              {t('catalog.configure')}
              <ArrowRight aria-hidden strokeWidth={1.75} />
            </Link>
          </Button>
        ),
        meta: { align: 'right', className: 'w-0 whitespace-nowrap' },
      }),
    ]);
  }, [format, t, text]);

  if (definitions.error instanceof ApiError && definitions.error.status === 403) return <ReportsDenied />;

  return (
    <ReportsShell tab="reports">
      <Banner tone="info" title={t('catalog.noticeTitle')}>
        {t('catalog.noticeBody')}
      </Banner>
      <Card flush>
        <DataTable
          label={t('catalog.label')}
          // No toolbar above the header: a sticky header would sit over the first row inside the card.
          stickyHeader={false}
          columns={columns}
          data={definitions.data ?? NO_ROWS}
          getRowId={(row) => row.key}
          status={definitions.status}
          error={definitions.error}
          onRetry={() => void definitions.refetch()}
          onRowClick={(row) => router.push(`/reports/${slugOf(row.key)}` as Route)}
          loadingLabel={t('catalog.loading')}
          loadingRows={8}
          empty={
            <EmptyState icon={<FileText strokeWidth={1.75} />} title={t('catalog.emptyTitle')}>
              {t('catalog.emptyBody')}
            </EmptyState>
          }
        />
      </Card>
      {definitions.data && definitions.data.length > 0 ? <Templates /> : null}
    </ReportsShell>
  );
}

/** The account's saved report settings, to run again or delete. */
function Templates() {
  const t = useTranslations('reports.templates');
  const format = useFormat();
  const text = useReportText();
  const templates = useTemplates();
  const [deleting, setDeleting] = useState<ReportTemplate>();

  return (
    <Card title={t('title')} description={t('description')}>
      {templates.isPending ? (
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-8">
          <Skeleton className="h-16 w-1/2" />
          <Skeleton className="h-16 w-1/3" />
        </div>
      ) : templates.isError ? (
        <ErrorState
          error={templates.error}
          onRetry={() => void templates.refetch()}
          retrying={templates.isFetching}
        />
      ) : templates.data.items.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-admin-border-default">
          {templates.data.items.map((template) => (
            <li
              key={template.id}
              className="flex flex-wrap items-center gap-x-16 gap-y-4 py-8 first:pt-0 last:pb-0"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate fga-body-strong text-text-primary">{template.name}</span>
                <span className="fga-caption text-admin-text-tertiary">
                  {[
                    text.name(template.report),
                    template.format ? text.formatName(template.format) : undefined,
                    t('updatedAt', { when: format.moment(template.updatedAt) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="flex items-center gap-4">
                <Button asChild variant="outline" size="small">
                  <Link
                    href={
                      `/reports/${slugOf(template.report)}?${new URLSearchParams(settingsOfTemplate(template) as Record<string, string>).toString()}` as Route
                    }
                    aria-label={t('openNamed', { name: template.name })}
                  >
                    <FolderOpen aria-hidden strokeWidth={1.75} />
                    {t('open')}
                  </Link>
                </Button>
                <IconButton
                  label={t('deleteNamed', { name: template.name })}
                  icon={<Trash2 strokeWidth={1.75} />}
                  size="small"
                  onClick={() => setDeleting(template)}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      {deleting ? <DeleteTemplateDialog template={deleting} onClose={() => setDeleting(undefined)} /> : null}
    </Card>
  );
}

function DeleteTemplateDialog({ template, onClose }: { template: ReportTemplate; onClose: () => void }) {
  const t = useTranslations('reports.templates');
  const remove = useDeleteTemplate();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('deleteTitle')}
      tone="danger"
      confirmLabel={t('delete')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(template.id, {
          onSuccess: () => {
            notify.success(t('deleted', { name: template.name }));
            onClose();
          },
        })
      }
    >
      <p>{t('deleteBody', { name: template.name })}</p>
      {remove.error ? <FailureBanner title={t('deleteFailed')} error={remove.error} /> : null}
    </ConfirmDialog>
  );
}
