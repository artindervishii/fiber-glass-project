'use client';

import {
  Archive,
  ChevronDown,
  MapPin,
  MapPinOff,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { Badge, StatusBadge } from '@/components/feedback/StatusBadge';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Drawer } from '@/components/overlay/Drawer';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/overlay/Menu';
import { EmptyValue, PersonCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { useAuditText } from '@/features/audit/useAuditText';
import { useFormat } from '@/features/reports/format';
import { DetailList, DetailRow, History, RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  type EmployeeAssignment,
  type JobSite,
  type Project,
  PROJECT_STATUSES,
  type ProjectStatus,
  type TeamAssignment,
  useJobSites,
  useProject,
  useProjectEmployees,
  useProjectHistory,
  useProjectTeams,
} from './api';
import { useMayReadProjects } from './access';
import {
  ArchiveProjectDialog,
  AssignTeamDialog,
  EditProjectDialog,
  JobSiteDialog,
  RemoveTeamDialog,
  RestoreProjectDialog,
  SiteActiveDialog,
} from './dialogs';
import { assignmentPhase, isLocated, siteAddress, sortAssignments, teamsAtSite } from './projectView';
import { useTimeline } from './useTimeline';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

type Open =
  | { kind: 'edit' }
  | { kind: 'archive' }
  | { kind: 'restore' }
  | { kind: 'addSite' }
  | { kind: 'editSite'; site: JobSite }
  | { kind: 'siteActive'; site: JobSite }
  | { kind: 'assign' }
  | { kind: 'removeTeam'; assignment: TeamAssignment };

/** Project · Details (11): job sites, teams and who is assigned; `site` opens one job site's details. */
export function ProjectPage({ id, site }: { id: string; site?: string }) {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  if (!useMayReadProjects()) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Detail id={id} initialSite={site} />;
}

function Detail({ id, initialSite }: { id: string; initialSite?: string }) {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const query = useProject(id);

  if (query.isPending) return <RecordSkeleton label={t('detail.loading')} />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('detail.notFoundTitle')}
          body={t('detail.notFoundBody')}
          backHref={'/projects' as Route}
          backLabel={t('detail.backToList')}
        />
      );
    }
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <PageBody>
          <PermissionDenied area={tNav('projects')}>{t('denied')}</PermissionDenied>
        </PageBody>
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('detail.errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  return <DetailPage project={query.data} initialSite={initialSite} />;
}

function DetailPage({ project, initialSite }: { project: Project; initialSite?: string }) {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const timeline = useTimeline();
  const timeZone = useTimeZone() ?? 'UTC';
  const can = useCan();
  const canManage = can('projects.manage');
  const today = todayIn(timeZone);
  const sites = useJobSites(project.id);
  const teams = useProjectTeams(project.id);
  const [employeesPage, setEmployeesPage] = useState(0);
  const employees = useProjectEmployees(project.id, today, employeesPage);
  const [selectedSite, setSelectedSite] = useState(initialSite);
  const [open, setOpen] = useState<Open>();
  const archived = project.status === 'ARCHIVED';
  const editable = canManage && !archived;

  const siteList = sites.data?.items ?? NO_ROWS;
  const assignments = useMemo(() => sortAssignments(teams.data ?? [], today), [teams.data, today]);
  const current = assignments.filter((assignment) => assignmentPhase(assignment, today) !== 'ended');
  const selected = siteList.find((site) => site.id === selectedSite);
  const span = timeline(project);

  const selectSite = useCallback(
    (siteId: string | undefined) => {
      setSelectedSite(siteId);
      const path = recordRoutes.project(project.id);
      router.replace((siteId ? `${path}?site=${encodeURIComponent(siteId)}` : path) as Route, {
        scroll: false,
      });
    },
    [project.id, router],
  );
  // Stable handlers for the job-site table, whose row menu is part of its columns.
  const onSelectSite = useCallback((site: JobSite) => selectSite(site.id), [selectSite]);
  const onEditSite = useCallback((site: JobSite) => setOpen({ kind: 'editSite', site }), []);
  const onToggleSite = useCallback((site: JobSite) => setOpen({ kind: 'siteActive', site }), []);

  const close = () => setOpen(undefined);
  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[{ label: tNav('projects'), href: '/projects' as Route }, { label: project.name }]}
        title={project.name}
        titleExtra={<StatusBadge status={project.status} />}
        description={[project.code, project.clientName, span?.line].filter(Boolean).join(' · ')}
        actions={
          editable ? (
            <>
              <Button size="large" className="max-tablet:hidden" onClick={() => setOpen({ kind: 'addSite' })}>
                <MapPin aria-hidden strokeWidth={1.75} />
                {t('actions.addSite')}
              </Button>
              <Button size="large" className="max-tablet:hidden" onClick={() => setOpen({ kind: 'assign' })}>
                <UsersRound aria-hidden strokeWidth={1.75} />
                {t('actions.assignTeam')}
              </Button>
              <Button size="large" onClick={() => setOpen({ kind: 'edit' })}>
                <Pencil aria-hidden strokeWidth={1.75} />
                {t('actions.edit')}
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button size="large" aria-label={t('actions.more')}>
                    {t('actions.more')}
                    <ChevronDown aria-hidden strokeWidth={1.75} />
                  </Button>
                </MenuTrigger>
                <MenuContent align="end" label={t('actions.more')}>
                  <MenuItem
                    icon={<Archive aria-hidden strokeWidth={1.75} />}
                    onSelect={() => setOpen({ kind: 'archive' })}
                  >
                    {t('actions.archive')}
                  </MenuItem>
                </MenuContent>
              </Menu>
            </>
          ) : undefined
        }
      />
      {archived ? (
        <Banner
          tone="info"
          title={t('detail.archivedTitle')}
          actions={
            canManage ? (
              <Button onClick={() => setOpen({ kind: 'restore' })}>
                <RotateCcw aria-hidden strokeWidth={1.75} />
                {t('actions.restore')}
              </Button>
            ) : undefined
          }
        >
          {t('detail.archivedBody')}
        </Banner>
      ) : project.status === 'PLANNED' || project.status === 'COMPLETED' ? (
        <Banner tone="info" title={t(`detail.notInApp.${project.status}.title`)}>
          {t(`detail.notInApp.${project.status}.body`)}
        </Banner>
      ) : null}
      <div className="grid grid-cols-2 gap-12 laptop:grid-cols-4">
        <StatCard
          label={t('tiles.sites')}
          value={project.jobSiteCount}
          loading={sites.isPending}
          caption={
            sites.data
              ? t('tiles.sitesActive', { count: siteList.filter((site) => site.active).length })
              : undefined
          }
        />
        <StatCard
          label={t('tiles.teams')}
          value={teams.data ? current.length : '–'}
          loading={teams.isPending}
          caption={
            teams.data
              ? current.length === 0
                ? t('tiles.noTeams')
                : t('tiles.teamsUpcoming', {
                    count: current.filter((assignment) => assignmentPhase(assignment, today) === 'upcoming')
                      .length,
                  })
              : undefined
          }
        />
        <StatCard
          label={t('tiles.employees')}
          value={employees.data ? employees.data.totalItems : '–'}
          loading={employees.isPending}
          caption={t('tiles.employeesCaption')}
        />
        <StatCard
          label={t('tiles.end')}
          value={project.endsOn ? format.date(project.endsOn) : t('tiles.openEnd')}
          caption={
            project.startsOn ? t('tiles.since', { date: format.date(project.startsOn) }) : t('tiles.noStart')
          }
        />
      </div>
      <div className="grid gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex min-w-0 flex-col gap-16">
          <SitesCard
            sites={siteList}
            status={sites.status}
            error={sites.error}
            onRetry={() => void sites.refetch()}
            assignments={assignments}
            today={today}
            selectedId={selectedSite}
            editable={editable}
            onSelect={onSelectSite}
            onAdd={() => setOpen({ kind: 'addSite' })}
            onEdit={onEditSite}
            onToggle={onToggleSite}
          />
          <EmployeesCard query={employees} onPageChange={setEmployeesPage} />
        </div>
        <div className="flex min-w-0 flex-col gap-16">
          <DetailsCard project={project} editable={editable} onEdit={() => setOpen({ kind: 'edit' })} />
          <TeamsCard
            assignments={assignments}
            status={teams.status}
            error={teams.error}
            onRetry={() => void teams.refetch()}
            today={today}
            editable={editable}
            onAssign={() => setOpen({ kind: 'assign' })}
            onRemove={(assignment) => setOpen({ kind: 'removeTeam', assignment })}
          />
          {can('audit.read') ? <HistoryCard projectId={project.id} /> : null}
        </div>
      </div>
      <SiteDrawer
        site={selected}
        loading={Boolean(selectedSite) && sites.isPending}
        assignments={assignments}
        today={today}
        editable={editable}
        onClose={() => selectSite(undefined)}
        onEdit={(site) => setOpen({ kind: 'editSite', site })}
        onToggle={(site) => setOpen({ kind: 'siteActive', site })}
      />
      {open?.kind === 'edit' ? <EditProjectDialog project={project} onClose={close} /> : null}
      {open?.kind === 'archive' ? <ArchiveProjectDialog project={project} onClose={close} /> : null}
      {open?.kind === 'restore' ? <RestoreProjectDialog project={project} onClose={close} /> : null}
      {open?.kind === 'addSite' ? (
        <JobSiteDialog projectId={project.id} onClose={close} onSaved={(site) => selectSite(site.id)} />
      ) : null}
      {open?.kind === 'editSite' ? (
        <JobSiteDialog projectId={project.id} site={open.site} onClose={close} />
      ) : null}
      {open?.kind === 'siteActive' ? (
        <SiteActiveDialog projectId={project.id} site={open.site} onClose={close} />
      ) : null}
      {open?.kind === 'assign' ? (
        <AssignTeamDialog project={project} sites={siteList} assigned={current} onClose={close} />
      ) : null}
      {open?.kind === 'removeTeam' ? (
        <RemoveTeamDialog projectId={project.id} assignment={open.assignment} onClose={close} />
      ) : null}
    </PageBody>
  );
}

function SitesCard({
  sites,
  status,
  error,
  onRetry,
  assignments,
  today,
  selectedId,
  editable,
  onSelect,
  onAdd,
  onEdit,
  onToggle,
}: {
  sites: readonly JobSite[];
  status: 'pending' | 'error' | 'success';
  error: unknown;
  onRetry: () => void;
  assignments: readonly TeamAssignment[];
  today: string;
  selectedId: string | undefined;
  editable: boolean;
  onSelect: (site: JobSite) => void;
  onAdd: () => void;
  onEdit: (site: JobSite) => void;
  onToggle: (site: JobSite) => void;
}) {
  const t = useTranslations('projects');
  const rows = useMemo(() => [...sites], [sites]);
  // Stable: DataTable rebuilds its columns, and so every cell, when the row menu changes.
  const rowActions = useCallback(
    (row: JobSite) => (
      <>
        <MenuItem onSelect={() => onSelect(row)}>{t('sites.details')}</MenuItem>
        {editable ? <MenuItem onSelect={() => onEdit(row)}>{t('sites.edit')}</MenuItem> : null}
        {editable ? (
          <MenuItem onSelect={() => onToggle(row)}>
            {row.active ? t('siteActive.deactivate') : t('siteActive.activate')}
          </MenuItem>
        ) : null}
      </>
    ),
    [editable, onEdit, onSelect, onToggle, t],
  );
  const columns = useMemo(() => {
    const helper = dataTableColumns<JobSite>();
    return helper.columns([
      helper.accessor('name', {
        header: t('sites.columns.site'),
        enableSorting: false,
        cell: ({ row }) => (
          <TwoLineCell
            primary={
              <span className="flex items-center gap-6">
                <span className="fga-body-strong text-text-primary">{row.original.name}</span>
                {row.original.id === selectedId ? (
                  <span className="sr-only">{t('sites.selected')}</span>
                ) : null}
              </span>
            }
            secondary={siteAddress(row.original) ?? row.original.description}
          />
        ),
      }),
      helper.display({
        id: 'teams',
        header: t('sites.columns.teams'),
        cell: ({ row }) => {
          const here = teamsAtSite(assignments, row.original.id, today);
          return here.length === 0 ? (
            <EmptyValue label={t('sites.noTeam')} />
          ) : (
            <span className="line-clamp-2">{here.map((assignment) => assignment.team.name).join(', ')}</span>
          );
        },
      }),
      helper.display({
        id: 'pin',
        header: t('sites.columns.pin'),
        meta: { className: 'hidden tablet:table-cell' },
        cell: ({ row }) =>
          isLocated(row.original) ? (
            <span className="inline-flex items-center gap-4 whitespace-nowrap">
              <MapPin aria-hidden className="size-16 text-admin-text-tertiary" strokeWidth={1.75} />
              {t('sites.located')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-4 whitespace-nowrap text-admin-text-tertiary">
              <MapPinOff aria-hidden className="size-16" strokeWidth={1.75} />
              {t('sites.noPin')}
            </span>
          ),
      }),
      helper.accessor('active', {
        header: t('sites.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.active ? 'ACTIVE' : 'INACTIVE'} />,
      }),
    ]);
  }, [assignments, selectedId, t, today]);

  return (
    <Card
      flush
      title={t('sites.title')}
      actions={
        editable ? (
          <Button variant="ghost" onClick={onAdd}>
            <Plus aria-hidden strokeWidth={1.75} />
            {t('actions.addSite')}
          </Button>
        ) : undefined
      }
    >
      <DataTable
        label={t('sites.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        status={status}
        error={error}
        onRetry={onRetry}
        onRowClick={onSelect}
        stickyHeader={false}
        loadingRows={3}
        rowActions={rowActions}
        empty={
          <EmptyState
            icon={<MapPin strokeWidth={1.75} />}
            title={t('sites.emptyTitle')}
            actions={
              editable ? (
                <Button variant="primary" onClick={onAdd}>
                  {t('actions.addSite')}
                </Button>
              ) : undefined
            }
          >
            {t('sites.emptyBody')}
          </EmptyState>
        }
      />
    </Card>
  );
}

function EmployeesCard({
  query,
  onPageChange,
}: {
  query: ReturnType<typeof useProjectEmployees>;
  onPageChange: (page: number) => void;
}) {
  const t = useTranslations('projects');
  const format = useFormat();
  const columns = useMemo(() => {
    const helper = dataTableColumns<EmployeeAssignment>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('employees.columns.employee'),
        cell: ({ row }) => (
          <Link
            href={recordRoutes.employee(row.original.employee.id)}
            className="rounded-control outline-none focus-visible:shadow-focus-ring"
          >
            <PersonCell
              name={row.original.employee.displayName}
              secondary={row.original.employee.employeeNumber}
            />
          </Link>
        ),
      }),
      helper.display({
        id: 'site',
        header: t('employees.columns.site'),
        cell: ({ row }) => row.original.jobSite?.name ?? t('assign.allSites'),
      }),
      helper.display({
        id: 'period',
        header: t('employees.columns.period'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.validTo
              ? format.range(row.original.validFrom, row.original.validTo)
              : t('timeline.from', { date: format.date(row.original.validFrom) })}
          </span>
        ),
      }),
    ]);
  }, [format, t]);

  return (
    <Card flush title={t('employees.title')} description={t('employees.description')}>
      <DataTable
        label={t('employees.title')}
        columns={columns}
        data={query.data?.items ?? NO_ROWS}
        getRowId={(row) => row.id}
        status={query.status}
        error={query.error}
        onRetry={() => void query.refetch()}
        page={query.data && query.data.totalPages > 1 ? query.data : undefined}
        onPageChange={onPageChange}
        itemsLabel={(total) => t('employees.items', { count: total })}
        fetching={query.isFetching && query.isPlaceholderData}
        stickyHeader={false}
        loadingRows={3}
        density="compact"
        empty={<EmptyState title={t('employees.emptyTitle')}>{t('employees.emptyBody')}</EmptyState>}
      />
    </Card>
  );
}

function DetailsCard({
  project,
  editable,
  onEdit,
}: {
  project: Project;
  editable: boolean;
  onEdit: () => void;
}) {
  const t = useTranslations('projects');
  const format = useFormat();
  return (
    <Card
      title={t('details.title')}
      actions={
        editable ? (
          <IconButton label={t('actions.edit')} icon={<Pencil strokeWidth={1.75} />} onClick={onEdit} />
        ) : undefined
      }
    >
      <DetailList>
        <DetailRow label={t('details.code')}>
          <span className="tabular-nums">{project.code}</span>
        </DetailRow>
        <DetailRow label={t('details.client')}>
          {project.clientName ?? <EmptyValue label={t('noClient')} />}
        </DetailRow>
        <DetailRow label={t('details.status')}>
          <StatusBadge status={project.status} />
        </DetailRow>
        <DetailRow label={t('details.start')}>
          {project.startsOn ? format.dayFull(project.startsOn) : <EmptyValue label={t('details.notSet')} />}
        </DetailRow>
        <DetailRow label={t('details.end')}>
          {project.endsOn ? format.dayFull(project.endsOn) : <EmptyValue label={t('details.notSet')} />}
        </DetailRow>
        {project.description ? (
          <DetailRow label={t('details.description')}>
            <span className="whitespace-pre-line">{project.description}</span>
          </DetailRow>
        ) : null}
        <DetailRow label={t('details.created')}>{format.momentFull(project.createdAt)}</DetailRow>
        <DetailRow label={t('details.updated')}>{format.momentFull(project.updatedAt)}</DetailRow>
      </DetailList>
    </Card>
  );
}

function TeamsCard({
  assignments,
  status,
  error,
  onRetry,
  today,
  editable,
  onAssign,
  onRemove,
}: {
  assignments: readonly TeamAssignment[];
  status: 'pending' | 'error' | 'success';
  error: unknown;
  onRetry: () => void;
  today: string;
  editable: boolean;
  onAssign: () => void;
  onRemove: (assignment: TeamAssignment) => void;
}) {
  const t = useTranslations('projects');
  const format = useFormat();
  return (
    <Card
      title={t('teams.title')}
      actions={
        editable ? (
          <Button variant="ghost" onClick={onAssign}>
            <Plus aria-hidden strokeWidth={1.75} />
            {t('actions.assignTeam')}
          </Button>
        ) : undefined
      }
    >
      {status === 'pending' ? (
        <div role="status" aria-label={t('teams.loading')} className="flex flex-col gap-12">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : status === 'error' ? (
        <ErrorState error={error} title={t('teams.failed')} onRetry={onRetry} />
      ) : assignments.length === 0 ? (
        <div className="flex flex-col items-start gap-8">
          <p className="fga-body-default text-admin-text-secondary">{t('teams.empty')}</p>
          {editable ? <Button onClick={onAssign}>{t('actions.assignTeam')}</Button> : null}
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-admin-border-default">
          {assignments.map((assignment) => {
            const phase = assignmentPhase(assignment, today);
            return (
              <li key={assignment.id} className="flex items-start gap-12 py-12 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="flex flex-wrap items-center gap-8">
                    <Link
                      href={recordRoutes.team(assignment.team.id)}
                      className="fga-body-strong text-text-primary underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring"
                    >
                      {assignment.team.name}
                    </Link>
                    {phase !== 'current' ? (
                      <Badge tone={phase === 'upcoming' ? 'accent' : 'neutral'}>
                        {t(`teams.phase.${phase}`)}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="fga-caption text-admin-text-tertiary">
                    {[
                      assignment.jobSite?.name ?? t('assign.allSites'),
                      t('teams.members', { count: assignment.memberCount }),
                    ].join(' · ')}
                  </span>
                  <span className="fga-caption text-admin-text-tertiary tabular-nums">
                    {assignment.validTo
                      ? format.range(assignment.validFrom, assignment.validTo)
                      : t('timeline.from', { date: format.date(assignment.validFrom) })}
                  </span>
                </div>
                {editable ? (
                  <IconButton
                    label={t('teams.remove', { team: assignment.team.name })}
                    icon={<Trash2 strokeWidth={1.75} />}
                    onClick={() => onRemove(assignment)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function HistoryCard({ projectId }: { projectId: string }) {
  const t = useTranslations('projects');
  const format = useFormat();
  const text = useAuditText();
  const errorMessage = useErrorMessage();
  const history = useProjectHistory(projectId, true);
  return (
    <Card title={t('history.title')}>
      {history.isPending ? (
        <div role="status" aria-label={t('history.loading')} className="flex flex-col gap-8">
          <Skeleton className="h-16 w-2/3" />
          <Skeleton className="h-16 w-1/2" />
        </div>
      ) : history.isError ? (
        <p role="alert" className="fga-caption text-status-danger-text">
          {errorMessage(history.error)}
        </p>
      ) : history.data.items.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('history.empty')}</p>
      ) : (
        <History
          label={t('history.title')}
          entries={history.data.items.map((entry, index) => {
            const status = entry.details?.status;
            return {
              key: entry.id,
              current: index === 0,
              title: isProjectStatus(status)
                ? t('history.withStatus', {
                    action: text.action(entry.action),
                    status: t(`status.${status}`),
                  })
                : text.action(entry.action),
              meta: [text.actor(entry), format.momentFull(entry.occurredAt)].join(' · '),
            };
          })}
        />
      )}
    </Card>
  );
}

function SiteDrawer({
  site,
  loading,
  assignments,
  today,
  editable,
  onClose,
  onEdit,
  onToggle,
}: {
  site: JobSite | undefined;
  loading: boolean;
  assignments: readonly TeamAssignment[];
  today: string;
  editable: boolean;
  onClose: () => void;
  onEdit: (site: JobSite) => void;
  onToggle: (site: JobSite) => void;
}) {
  const t = useTranslations('projects');
  const format = useFormat();
  const formatter = useFormatter();
  const coordinate = (value: number) => formatter.number(value, { maximumFractionDigits: 6 });
  const here = site ? teamsAtSite(assignments, site.id, today) : [];
  return (
    <Drawer
      open={Boolean(site) || loading}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={site?.name ?? t('sites.loadingSite')}
      headerExtra={site ? <StatusBadge status={site.active ? 'ACTIVE' : 'INACTIVE'} /> : undefined}
      footer={
        site && editable ? (
          <>
            <Button onClick={() => onToggle(site)}>
              {site.active ? t('siteActive.deactivate') : t('siteActive.activate')}
            </Button>
            <Button variant="primary" onClick={() => onEdit(site)}>
              <Pencil aria-hidden strokeWidth={1.75} />
              {t('sites.edit')}
            </Button>
          </>
        ) : undefined
      }
    >
      {site ? (
        <div className="flex flex-col gap-24">
          {!site.active ? (
            <Banner tone="info" title={t('sites.inactiveTitle')}>
              {t('sites.inactiveBody')}
            </Banner>
          ) : null}
          <DetailList>
            <DetailRow label={t('sites.address')}>
              {siteAddress(site) ?? <EmptyValue label={t('details.notSet')} />}
            </DetailRow>
            <DetailRow label={t('sites.description')}>
              {site.description ?? <EmptyValue label={t('details.notSet')} />}
            </DetailRow>
            <DetailRow label={t('sites.position')}>
              {isLocated(site) ? (
                <span className="tabular-nums">
                  {t('sites.coordinates', {
                    latitude: coordinate(site.latitude ?? 0),
                    longitude: coordinate(site.longitude ?? 0),
                  })}
                </span>
              ) : (
                <span className="text-admin-text-tertiary">{t('sites.noPinLong')}</span>
              )}
            </DetailRow>
            <DetailRow label={t('sites.created')}>{format.momentFull(site.createdAt)}</DetailRow>
            <DetailRow label={t('sites.updated')}>{format.momentFull(site.updatedAt)}</DetailRow>
          </DetailList>
          <section className="flex flex-col gap-8">
            <h3 className="fga-label text-admin-text-tertiary">{t('sites.teamsHere')}</h3>
            {here.length === 0 ? (
              <p className="fga-body-default text-admin-text-secondary">{t('sites.noTeamLong')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-admin-border-default">
                {here.map((assignment) => (
                  <li key={assignment.id} className="flex flex-col gap-2 py-8 first:pt-0 last:pb-0">
                    <span className="fga-body-strong text-text-primary">{assignment.team.name}</span>
                    <span className="fga-caption text-admin-text-tertiary">
                      {[
                        assignment.jobSite ? t('sites.thisSite') : t('assign.allSites'),
                        t('teams.members', { count: assignment.memberCount }),
                        assignment.validTo
                          ? format.range(assignment.validFrom, assignment.validTo)
                          : t('timeline.from', { date: format.date(assignment.validFrom) }),
                      ].join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <div role="status" aria-label={t('sites.loadingSite')} className="flex flex-col gap-12">
          <Skeleton className="h-16 w-2/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-1/2" />
        </div>
      )}
    </Drawer>
  );
}
