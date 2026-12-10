'use client';

import type { RowSelectionState } from '@tanstack/react-table';
import { Clock, Plus, UserCheck, UserX, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/button/Button';
import { EmptyState, NoResults } from '@/components/feedback/States';
import { StatusBadge, StatusMark } from '@/components/feedback/StatusBadge';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Tabs } from '@/components/navigation/Tabs';
import { BulkBar } from '@/components/table/BulkBar';
import { EmptyValue, PersonCell } from '@/components/table/cells';
import { ColumnsMenu, DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { MenuItem, MenuSeparator } from '@/components/overlay/Menu';
import { PermissionDenied } from '@/features/shell';
import { DEFAULT_PAGE_SIZE, fromSortParam, type SortState } from '@/lib/api/pagination';
import { canForOthers } from '@/lib/auth/access';
import { useAccess, useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { todayIn } from '@/components/date/dates';
import { breakpoints } from '@/theme/tokens';
import { useTeamOptions } from '../teams/api';
import { useDurationFormat } from '../working-hours/format';
import { ActivateDialog, DeactivateDialog } from './AccountDialogs';
import { SetupStateMark } from './AccountSetup';
import {
  EMPLOYEE_SORT_FIELDS,
  type EmployeeSortField,
  type EmployeeSummary,
  INVITATION_FILTERS,
  type InvitationFilter,
  useEmployeeCount,
  useEmployees,
  useRoles,
} from './api';
import { BulkAssignTeamDialog, BulkDeactivateDialog } from './BulkDialogs';
import { ChoiceFilter } from './ChoiceFilter';
import { useQueryParams, useSearchParam } from './useQueryParams';

type StatusTab = 'active' | 'inactive' | 'all';
const STATUS_TABS: readonly StatusTab[] = ['active', 'inactive', 'all'];
const DEFAULT_SORT: SortState<EmployeeSortField> = { field: 'lastName', direction: 'asc' };
const HIDEABLE = ['employeeNumber', 'jobTitle', 'team', 'supervisor', 'weekly', 'status', 'today'] as const;
/**
 * Whether the window is at least `px` wide; the server render assumes it is. Used to start narrow windows with
 * fewer columns.
 */
function useWindowAtLeast(px: number) {
  const query = `(min-width: ${px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
}

/** Employees (04): the directory with status tabs, search, team and role filters, and bulk actions. */
export function EmployeesDirectory() {
  const t = useTranslations('employees');
  const tNav = useTranslations('shell.nav');
  const access = useAccess();
  if (
    !canForOthers(access, 'employees.read') &&
    !access.permissions.some((p) => p.code === 'employees.manage')
  ) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('employees')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Directory />;
}

function Directory() {
  const t = useTranslations('employees');
  const router = useRouter();
  const can = useCan();
  const timeZone = useTimeZone() ?? 'UTC';
  const params = useQueryParams();
  const canManage = can('employees.manage');
  const canManageTeams = can('teams.manage');
  const canSeeHours = can('timesheets.read', 'TEAM');
  // The backend adds today's state only to rows whose attendance the account may read.
  const canSeeAttendance = can('attendance.read', 'TEAM');
  const tAccount = useTranslations('employees.account.invitationStatus');
  const { duration } = useDurationFormat();

  const status = (STATUS_TABS as readonly string[]).includes(params.get('status') ?? '')
    ? (params.get('status') as StatusTab)
    : 'active';
  const teamId = params.get('team');
  const role = params.get('role');
  const invitationParam = params.get('invitation');
  const invitation = (INVITATION_FILTERS as readonly string[]).includes(invitationParam ?? '')
    ? (invitationParam as InvitationFilter)
    : undefined;
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', DEFAULT_PAGE_SIZE);
  const sort = fromSortParam(params.get('sort'), EMPLOYEE_SORT_FIELDS) ?? DEFAULT_SORT;
  const [selection, setSelection] = useState<RowSelectionState>({});
  const {
    text: searchText,
    setText: setSearchText,
    applied: searchApplied,
  } = useSearchParam(params, { onChange: () => setSelection({}) });

  // What the person chose in the Columns menu wins. Until then, so status and today stay in view, job title
  // starts hidden below 1440 px and weekly hours below 1280 px.
  const [chosenColumns, setVisibility] = useState<Record<string, boolean>>({});
  const wide = useWindowAtLeast(breakpoints.wide);
  const desktop = useWindowAtLeast(breakpoints.desktop);
  const visibility = {
    ...(wide ? {} : { jobTitle: false }),
    ...(desktop ? {} : { weekly: false }),
    ...chosenColumns,
  };
  const [deactivating, setDeactivating] = useState<EmployeeSummary>();
  const [activating, setActivating] = useState<EmployeeSummary>();
  const [bulk, setBulk] = useState<'team' | 'deactivate'>();

  const query = {
    page,
    size,
    sort,
    search: searchApplied || undefined,
    teamId,
    role,
    invitation,
    active: status === 'all' ? undefined : status === 'active',
  };
  const list = useEmployees(query);
  const activeCount = useEmployeeCount(true);
  const inactiveCount = useEmployeeCount(false);
  const teams = useTeamOptions();
  const roles = useRoles(canManage || can('roles.manage'));

  const setFilter = (changes: Record<string, string | number | undefined>) => {
    setSelection({});
    params.set({ ...changes, page: undefined });
  };

  const rows = list.data?.items ?? [];
  const selectedRows = rows.filter((row) => selection[row.id]);
  const filtered = Boolean(searchApplied || teamId || role || invitation);

  const columns = useMemo(() => {
    const helper = dataTableColumns<EmployeeSummary>();
    return helper.columns([
      helper.accessor('lastName', {
        id: 'lastName',
        header: t('columns.employee'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <Link
            href={recordRoutes.employee(row.original.id)}
            className="block rounded-cell outline-none focus-visible:shadow-focus-ring"
          >
            <PersonCell name={row.original.displayName} secondary={row.original.email} />
          </Link>
        ),
      }),
      helper.accessor('employeeNumber', {
        id: 'employeeNumber',
        header: t('columns.number'),
        cell: ({ getValue }) => <span className="whitespace-nowrap tabular-nums">{getValue()}</span>,
      }),
      helper.accessor('jobTitle', {
        id: 'jobTitle',
        header: t('columns.jobTitle'),
        enableSorting: false,
        cell: ({ getValue }) => getValue() ?? <EmptyValue label={t('none')} />,
      }),
      helper.display({
        id: 'team',
        header: t('columns.team'),
        cell: ({ row }) => (row.original.team ? row.original.team.name : <EmptyValue label={t('noTeam')} />),
      }),
      helper.display({
        id: 'supervisor',
        header: t('columns.supervisor'),
        cell: ({ row }) =>
          row.original.supervisor ? (
            <span className="whitespace-nowrap">{row.original.supervisor.displayName}</span>
          ) : (
            <EmptyValue label={t('none')} />
          ),
      }),
      helper.display({
        id: 'weekly',
        header: t('columns.weekly'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.workSchedule ? (
            <span className="whitespace-nowrap tabular-nums" title={row.original.workSchedule.name}>
              {duration(row.original.workSchedule.weeklyMinutes)}
            </span>
          ) : (
            <EmptyValue label={t('none')} />
          ),
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => {
          const { active, setupState } = row.original;
          // An active employee who has not chosen a password yet shows how far their account is set up.
          if (active && setupState && setupState !== 'ACTIVE') return <SetupStateMark state={setupState} />;
          return <StatusBadge status={active ? 'ACTIVE' : 'INACTIVE'} />;
        },
      }),
      ...(canSeeAttendance
        ? [
            helper.display({
              id: 'today',
              header: t('columns.today'),
              cell: ({ row }) => {
                const state = row.original.attendanceState;
                if (!state || !row.original.active) return <EmptyValue label={t('none')} />;
                return state === 'NOT_WORKING' ? (
                  <StatusMark tone="neutral" hollow>
                    {t('notWorking')}
                  </StatusMark>
                ) : (
                  <StatusBadge status={state} />
                );
              },
            }),
          ]
        : []),
    ]);
  }, [canSeeAttendance, duration, t]);

  const columnLabels = HIDEABLE.filter((id) => id !== 'today' || canSeeAttendance).map((id) => ({
    id,
    label: t(`columns.${id === 'employeeNumber' ? 'number' : id}`),
  }));

  const counts = {
    active: activeCount.data,
    inactive: inactiveCount.data,
    all:
      activeCount.data !== undefined && inactiveCount.data !== undefined
        ? activeCount.data + inactiveCount.data
        : undefined,
  };

  const teamOptions = (teams.data ?? []).map((team) => ({
    value: team.id,
    label: team.name,
    hint: team.supervisors.map((s) => s.displayName).join(', ') || undefined,
  }));
  const roleOptions = (roles.data ?? []).map((r) => ({ value: r.code, label: r.name }));
  const invitationOptions = INVITATION_FILTERS.map((value) => ({
    value,
    label: value === 'NONE' ? t('filters.noInvitation') : tAccount(value),
  }));
  const bulkEnabled = canManage || canManageTeams;

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={
          counts.active !== undefined && counts.inactive !== undefined
            ? t('summary', { active: counts.active, inactive: counts.inactive })
            : t('description')
        }
        actions={
          canManage ? (
            <Button asChild variant="primary" size="large" icon={<Plus strokeWidth={1.75} />}>
              <Link href="/employees/new">{t('add')}</Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs<StatusTab>
        aria-label={t('statusTabs')}
        value={status}
        onValueChange={(next) => setFilter({ status: next === 'active' ? undefined : next })}
        items={STATUS_TABS.map((tab) => ({ value: tab, label: t(`tabs.${tab}`), count: counts[tab] }))}
      />
      <DataTable<EmployeeSummary>
        label={t('title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        fetching={list.isFetching && list.isPlaceholderData}
        loadingLabel={t('loading')}
        page={list.data}
        onPageChange={(next) => {
          setSelection({});
          params.set({ page: next || undefined });
        }}
        onPageSizeChange={(next) => setFilter({ size: next === DEFAULT_PAGE_SIZE ? undefined : next })}
        itemsLabel={(total) => t('items', { count: total })}
        sort={sort}
        onSortChange={(next) =>
          setFilter({
            sort:
              next && (next.field !== DEFAULT_SORT.field || next.direction !== DEFAULT_SORT.direction)
                ? `${next.field},${next.direction}`
                : undefined,
          })
        }
        columnVisibility={visibility}
        onColumnVisibilityChange={setVisibility}
        rowSelection={bulkEnabled ? selection : undefined}
        onRowSelectionChange={bulkEnabled ? setSelection : undefined}
        onRowClick={(row) => router.push(recordRoutes.employee(row.id))}
        rowActions={(row) => (
          <>
            <MenuItem asChild>
              <Link href={recordRoutes.employee(row.id)}>{t('actions.open')}</Link>
            </MenuItem>
            {canSeeHours ? (
              <MenuItem asChild>
                <Link href={recordRoutes.employeeHours(row.id, todayIn(timeZone))}>
                  <Clock aria-hidden strokeWidth={1.75} />
                  {t('actions.hours')}
                </Link>
              </MenuItem>
            ) : null}
            {canManage ? (
              <>
                <MenuSeparator />
                {row.active ? (
                  <MenuItem danger icon={<UserX strokeWidth={1.75} />} onSelect={() => setDeactivating(row)}>
                    {t('actions.deactivate')}
                  </MenuItem>
                ) : (
                  <MenuItem icon={<UserCheck strokeWidth={1.75} />} onSelect={() => setActivating(row)}>
                    {t('actions.activate')}
                  </MenuItem>
                )}
              </>
            ) : null}
          </>
        )}
        toolbar={
          <FilterBar
            search={{ value: searchText, onValueChange: setSearchText, label: t('search') }}
            filters={
              <>
                <ChoiceFilter
                  label={t('filters.team')}
                  value={teamId}
                  options={teamOptions}
                  loading={teams.isPending}
                  failed={teams.isError}
                  onChange={(value) => setFilter({ team: value })}
                />
                {roles.isSuccess || roles.isPending ? (
                  <ChoiceFilter
                    label={t('filters.role')}
                    value={role}
                    options={roleOptions}
                    loading={roles.isPending && roles.fetchStatus !== 'idle'}
                    onChange={(value) => setFilter({ role: value })}
                  />
                ) : null}
                {canManage ? (
                  <ChoiceFilter
                    label={t('filters.invitation')}
                    value={invitation}
                    options={invitationOptions}
                    onChange={(value) => setFilter({ invitation: value })}
                  />
                ) : null}
              </>
            }
            onClearAll={() => {
              setSearchText('');
              setFilter({ q: undefined, team: undefined, role: undefined, invitation: undefined });
            }}
            actions={
              <ColumnsMenu
                columns={columnLabels}
                visibility={visibility}
                onVisibilityChange={setVisibility}
                onReset={() => setVisibility({})}
              />
            }
          />
        }
        bulkBar={
          <BulkBar count={selectedRows.length} onClear={() => setSelection({})}>
            {canManageTeams ? (
              <Button icon={<UsersRound strokeWidth={1.75} />} onClick={() => setBulk('team')}>
                {t('bulk.assignTeam')}
              </Button>
            ) : null}
            {canManage ? (
              <Button
                variant="destructive"
                icon={<UserX strokeWidth={1.75} />}
                disabled={!selectedRows.some((row) => row.active)}
                onClick={() => setBulk('deactivate')}
              >
                {t('bulk.deactivate')}
              </Button>
            ) : null}
          </BulkBar>
        }
        empty={
          filtered ? (
            <NoResults
              query={searchApplied || undefined}
              onClear={() => {
                setSearchText('');
                setFilter({ q: undefined, team: undefined, role: undefined, invitation: undefined });
              }}
            >
              {status === 'active' ? t('noResultsActive') : t('noResults')}
            </NoResults>
          ) : (
            <EmptyState
              title={status === 'inactive' ? t('emptyInactiveTitle') : t('emptyTitle')}
              actions={
                canManage && status !== 'inactive' ? (
                  <Button asChild variant="primary" icon={<Plus strokeWidth={1.75} />}>
                    <Link href="/employees/new">{t('add')}</Link>
                  </Button>
                ) : undefined
              }
            >
              {status === 'inactive' ? t('emptyInactiveBody') : t('emptyBody')}
            </EmptyState>
          )
        }
      />
      {deactivating ? (
        <DeactivateDialog
          employeeId={deactivating.id}
          open
          onOpenChange={(open) => (open ? undefined : setDeactivating(undefined))}
        />
      ) : null}
      {activating ? (
        <ActivateDialog
          employee={activating}
          setupState={activating.setupState}
          open
          onOpenChange={(open) => (open ? undefined : setActivating(undefined))}
        />
      ) : null}
      <BulkAssignTeamDialog
        open={bulk === 'team'}
        employees={selectedRows}
        teams={teams.data ?? []}
        onOpenChange={(open) => setBulk(open ? 'team' : undefined)}
        onDone={() => setSelection({})}
      />
      <BulkDeactivateDialog
        open={bulk === 'deactivate'}
        employees={selectedRows.filter((row) => row.active)}
        onOpenChange={(open) => setBulk(open ? 'deactivate' : undefined)}
        onDone={() => setSelection({})}
      />
    </PageBody>
  );
}
