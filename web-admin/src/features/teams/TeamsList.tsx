'use client';

import { useQueries } from '@tanstack/react-query';
import { Plus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { ChartLegend } from '@/components/charts/Charts';
import { StatusBar } from '@/components/data/Stat';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Tabs } from '@/components/navigation/Tabs';
import { EmptyValue, PersonCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useQueryParams, useSearchParam } from '../employees/useQueryParams';
import { useDurationFormat } from '../working-hours/format';
import { type TeamSummary, teamOverviewQuery, useTeams } from './api';
import { useAvailability } from './availability';
import { TeamFormDrawer } from './TeamFormDrawer';
import { UpcomingLeave } from './UpcomingLeave';

const STATUS_TABS = ['active', 'inactive'] as const;
type StatusTab = (typeof STATUS_TABS)[number];

/**
 * Teams (05): every crew with its supervisors, size, who is working today and this week's overtime, plus the
 * leave coming up. `creating` opens the Create team drawer over the list (`/teams/new`).
 */
export function TeamsList({ creating = false }: { creating?: boolean }) {
  const t = useTranslations('teams');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const router = useRouter();
  const allowed = can('teams.manage') || can('employees.read', 'TEAM') || can('attendance.read', 'TEAM');
  if (!allowed) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('teams')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return (
    <>
      <List />
      {can('teams.manage') ? (
        <TeamFormDrawer
          open={creating}
          onOpenChange={(open) => {
            if (!open) router.push('/teams');
          }}
          onSaved={(team) => router.push(recordRoutes.team(team.id))}
        />
      ) : null}
    </>
  );
}

function List() {
  const t = useTranslations('teams');
  const can = useCan();
  const router = useRouter();
  const params = useQueryParams();
  const { signed } = useDurationFormat();
  const availability = useAvailability();
  const statusParam = params.get('status');
  const status: StatusTab = statusParam === 'inactive' ? 'inactive' : 'active';
  const { text: searchText, setText: setSearchText, applied: search } = useSearchParam(params);
  const teams = useTeams({ active: status === 'active', page: 0, size: 100 });
  const canLive =
    can('attendance.read', 'TEAM') || can('leave.read', 'TEAM') || can('timesheets.read', 'TEAM');

  // Teams are few; searching name, description and supervisors happens on the loaded list.
  const rows = useMemo(() => {
    const items = teams.data?.items ?? [];
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return items;
    return items.filter((team) =>
      [team.name, team.description ?? '', ...team.supervisors.map((s) => s.displayName)].some((text) =>
        text.toLocaleLowerCase().includes(needle),
      ),
    );
  }, [teams.data, search]);

  const overviews = useQueries({
    queries: rows.map((team) => ({ ...teamOverviewQuery(team.id), enabled: canLive && status === 'active' })),
  });
  const overviewById = useMemo(
    () => new Map(rows.map((team, index) => [team.id, overviews[index]])),
    [rows, overviews],
  );

  const columns = useMemo(() => {
    const helper = dataTableColumns<TeamSummary>();
    return helper.columns([
      helper.display({
        id: 'name',
        header: t('columns.team'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <Link
            href={recordRoutes.team(row.original.id)}
            className="block rounded-cell outline-none focus-visible:shadow-focus-ring"
          >
            <TwoLineCell
              primary={<span className="fga-body-strong">{row.original.name}</span>}
              secondary={row.original.description}
            />
          </Link>
        ),
      }),
      helper.display({
        id: 'supervisors',
        header: t('columns.supervisors'),
        cell: ({ row }) => {
          const [first, ...rest] = row.original.supervisors;
          if (!first) return <EmptyValue label={t('noSupervisor')} />;
          return (
            <PersonCell
              name={first.displayName}
              secondary={rest.length > 0 ? t('andMore', { count: rest.length }) : undefined}
            />
          );
        },
      }),
      helper.display({
        id: 'members',
        header: t('columns.members'),
        meta: { align: 'right' },
        cell: ({ row }) => row.original.memberCount,
      }),
      helper.display({
        id: 'today',
        header: t('columns.today'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => {
          const overview = overviewById.get(row.original.id);
          if (!overview || status === 'inactive' || !canLive) return <EmptyValue label={t('notAvailable')} />;
          if (overview.isPending) return <Skeleton className="h-8 w-full" />;
          if (overview.isError || !overview.data?.attendance) return <EmptyValue label={t('notAvailable')} />;
          const data = overview.data;
          return (
            <div className="flex min-w-0 flex-col gap-4">
              <StatusBar
                segments={availability.segments(data)}
                label={t('todayLabel', { team: row.original.name })}
              />
              <span className="fga-caption text-admin-text-tertiary">
                {t('todayCaption', {
                  working: data.attendance?.workingNow ?? 0,
                  onBreak: data.attendance?.onBreak ?? 0,
                })}
              </span>
            </div>
          );
        },
      }),
      helper.display({
        id: 'overtime',
        header: t('columns.overtime'),
        meta: { align: 'right' },
        cell: ({ row }) => {
          const minutes = overviewById.get(row.original.id)?.data?.overtimeMinutesThisWeek;
          return minutes === undefined ? <EmptyValue label={t('notAvailable')} /> : signed(minutes);
        },
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.active ? 'ACTIVE' : 'INACTIVE'} />,
      }),
    ]);
  }, [availability, canLive, overviewById, signed, status, t]);

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={teams.data ? t('summary', { count: teams.data.totalItems }) : t('description')}
        actions={
          can('teams.manage') ? (
            <Button asChild variant="primary" size="large">
              <Link href="/teams/new">
                <Plus strokeWidth={1.75} />
                {t('create')}
              </Link>
            </Button>
          ) : null
        }
      />
      <Tabs
        aria-label={t('statusTabs')}
        value={status}
        onValueChange={(next) => params.set({ status: next === 'active' ? undefined : next })}
        items={STATUS_TABS.map((tab) => ({ value: tab, label: t(`tabs.${tab}`) }))}
      />
      <DataTable<TeamSummary>
        label={t('title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        status={teams.status}
        error={teams.error}
        onRetry={() => void teams.refetch()}
        loadingLabel={t('loading')}
        onRowClick={(row) => router.push(recordRoutes.team(row.id))}
        stickyHeader={false}
        toolbar={
          <FilterBar
            search={{
              value: searchText,
              onValueChange: setSearchText,
              label: t('search'),
              placeholder: t('search'),
            }}
            actions={status === 'active' && canLive ? <ChartLegend items={availability.legend} /> : undefined}
          />
        }
        empty={
          search ? (
            <NoResults query={search} onClear={() => setSearchText('')} />
          ) : (
            <EmptyState
              icon={<UsersRound strokeWidth={1.75} />}
              title={status === 'inactive' ? t('emptyInactiveTitle') : t('emptyTitle')}
              actions={
                status === 'active' && can('teams.manage') ? (
                  <Button asChild>
                    <Link href="/teams/new">{t('create')}</Link>
                  </Button>
                ) : undefined
              }
            >
              {status === 'inactive' ? t('emptyInactiveBody') : t('emptyBody')}
            </EmptyState>
          )
        }
      />
      {can('leave.read', 'TEAM') && status === 'active' ? <UpcomingLeave /> : null}
    </PageBody>
  );
}
