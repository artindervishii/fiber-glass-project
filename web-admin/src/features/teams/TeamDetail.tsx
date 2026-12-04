'use client';

import {
  AlarmClockOff,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Ellipsis,
  MapPinned,
  Pencil,
  Power,
  PowerOff,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { StatusBar } from '@/components/data/Stat';
import { presetRange, todayIn } from '@/components/date/dates';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { StatusBadge, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/overlay/Menu';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { PageBody } from '@/components/navigation/PageHeader';
import { EmptyValue, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PageCrumbs, PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { localDateOf } from '../attendance/time';
import { useTimesheetSummary, type SummaryRow } from '../working-hours/api';
import { Figure } from '../working-hours/Figure';
import { progressRatio, useClockTime, useDayFormat, useDurationFormat } from '../working-hours/format';
import { Meter } from '../working-hours/WeekStrip';
import {
  type EmployeeRef,
  type MemberStatus,
  type Team,
  useChangeMembership,
  useDeleteTeam,
  useTeam,
  useTeamOverview,
  useTeamStatus,
  useUpcomingLeave,
  useUpdateTeam,
} from './api';
import { AssignEmployeesDialog } from './AssignEmployeesDialog';
import { useAvailability } from './availability';
import { TeamFormDrawer } from './TeamFormDrawer';
import { UpcomingLeave } from './UpcomingLeave';
import { useOvertimeRule } from '../working-hours/overtimeRule';

type Period = 'week' | 'month';

interface MemberRow {
  member: EmployeeRef;
  supervisor: boolean;
  status?: MemberStatus;
  onLeaveToday: boolean;
  summary?: SummaryRow;
}

/** One team (05): who is working now, the members' hours and problems, details, leave coming up. */
export function TeamDetail({ teamId }: { teamId: string }) {
  const t = useTranslations('teams.detail');
  const tNav = useTranslations('shell.nav');
  const query = useTeam(teamId);

  if (query.isPending) return <DetailSkeleton />;
  if (query.isError) {
    const error = query.error;
    return (
      <PageBody>
        <PageCrumbs crumbs={[{ label: tNav('teams'), href: '/teams' }]} />
        {error instanceof ApiError && error.status === 403 ? (
          <PermissionDenied area={tNav('teams')}>{t('denied')}</PermissionDenied>
        ) : error instanceof ApiError && error.code === 'NOT_FOUND' ? (
          <EmptyState
            icon={<UsersRound strokeWidth={1.75} />}
            title={t('notFoundTitle')}
            actions={
              <Button asChild>
                <Link href="/teams">{t('backToTeams')}</Link>
              </Button>
            }
          >
            {t('notFoundBody')}
          </EmptyState>
        ) : (
          <ErrorState error={error} title={t('failed')} onRetry={() => void query.refetch()} />
        )}
      </PageBody>
    );
  }
  return <Detail team={query.data} />;
}

function Detail({ team }: { team: Team }) {
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const manage = can('teams.manage');
  const live = can('attendance.read', 'TEAM');
  const hours = can('timesheets.read', 'TEAM');
  const leave = can('leave.read', 'TEAM');
  const [dialog, setDialog] = useState<'assign' | 'edit' | 'delete' | 'deactivate' | undefined>();
  const [editKey, setEditKey] = useState(0);

  return (
    <PageBody>
      <PageCrumbs
        crumbs={[{ label: tNav('teams'), href: '/teams' }, { label: team.name }]}
        title={team.name}
      />
      <Header
        team={team}
        manage={manage}
        onAssign={() => setDialog('assign')}
        onEdit={() => {
          setEditKey((key) => key + 1);
          setDialog('edit');
        }}
        onDelete={() => setDialog('delete')}
        onDeactivate={() => setDialog('deactivate')}
      />
      <ConnectionBanner />
      {team.active && team.members.length > 0 && (live || leave || hours) ? (
        <Summary team={team} live={live} leave={leave} />
      ) : null}
      <div className="grid items-start gap-card-gap desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)]">
        <Members team={team} manage={manage} onAssign={() => setDialog('assign')} />
        <div className="flex min-w-0 flex-col gap-card-gap">
          {team.active && (live || can('corrections.read', 'TEAM') || leave) ? (
            <Attention team={team} />
          ) : null}
          <DetailsCard team={team} />
          {team.active && leave ? <UpcomingLeave teamId={team.id} compact /> : null}
        </div>
      </div>
      {manage ? (
        <>
          {dialog === 'assign' ? (
            <AssignEmployeesDialog
              team={team}
              open
              onOpenChange={(open) => setDialog(open ? 'assign' : undefined)}
            />
          ) : null}
          <TeamFormDrawer
            key={editKey}
            team={team}
            open={dialog === 'edit'}
            onOpenChange={(open) => setDialog(open ? 'edit' : undefined)}
          />
          <DeleteDialog
            team={team}
            open={dialog === 'delete'}
            onOpenChange={(open) => setDialog(open ? 'delete' : undefined)}
            onDeactivate={() => setDialog('deactivate')}
          />
          <ActiveDialog
            team={team}
            open={dialog === 'deactivate'}
            onOpenChange={(open) => setDialog(open ? 'deactivate' : undefined)}
          />
        </>
      ) : null}
    </PageBody>
  );
}

function Header({
  team,
  manage,
  onAssign,
  onEdit,
  onDelete,
  onDeactivate,
}: {
  team: Team;
  manage: boolean;
  onAssign: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDeactivate: () => void;
}) {
  const t = useTranslations('teams.detail');
  const tNav = useTranslations('shell.nav');
  const supervisors = team.supervisors.map((s) => s.displayName).join(', ');
  return (
    <header className="flex flex-col gap-8">
      <Breadcrumbs crumbs={[{ label: tNav('teams'), href: '/teams' }, { label: team.name }]} />
      <div className="flex flex-wrap items-start justify-between gap-16">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-12 gap-y-4">
            <h1 className="fga-heading-page text-text-primary">{team.name}</h1>
            <StatusBadge status={team.active ? 'ACTIVE' : 'INACTIVE'} />
          </div>
          <p className="flex flex-wrap items-center gap-x-6 fga-body-default text-admin-text-tertiary">
            <span>{supervisors ? t('supervisedBy', { names: supervisors }) : t('noSupervisor')}</span>
            <span aria-hidden>·</span>
            <span>{t('memberCount', { count: team.members.length })}</span>
            {team.description ? (
              <>
                <span aria-hidden>·</span>
                <span className="min-w-0">{team.description}</span>
              </>
            ) : null}
          </p>
        </div>
        {manage ? (
          <div className="flex flex-wrap items-center gap-8">
            {team.active ? (
              <Button size="large" icon={<UserPlus strokeWidth={1.75} />} onClick={onAssign}>
                {t('assign')}
              </Button>
            ) : null}
            <Button size="large" icon={<Pencil strokeWidth={1.75} />} onClick={onEdit}>
              {t('edit')}
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <IconButton
                  size="large"
                  variant="outline"
                  label={t('more')}
                  icon={<Ellipsis strokeWidth={1.75} />}
                />
              </MenuTrigger>
              <MenuContent>
                {team.active ? (
                  <MenuItem icon={<PowerOff strokeWidth={1.75} />} onSelect={onDeactivate}>
                    {t('deactivate')}
                  </MenuItem>
                ) : (
                  <MenuItem icon={<Power strokeWidth={1.75} />} onSelect={onDeactivate}>
                    {t('activate')}
                  </MenuItem>
                )}
                <MenuSeparator />
                <MenuItem danger icon={<Trash2 strokeWidth={1.75} />} onSelect={onDelete}>
                  {t('delete')}
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        ) : null}
      </div>
    </header>
  );
}

/** Today's picture and this week's overtime, in one divided card. */
function Summary({ team, live, leave }: { team: Team; live: boolean; leave: boolean }) {
  const t = useTranslations('teams.detail.summary');
  const rule = useOvertimeRule();
  const { signed } = useDurationFormat();
  const availability = useAvailability();
  const overview = useTeamOverview(team.id);

  if (overview.isError) {
    return (
      <Card>
        <ErrorState error={overview.error} title={t('failed')} onRetry={() => void overview.refetch()} />
      </Card>
    );
  }
  const data = overview.data;
  return (
    <Card flush>
      <dl className="grid divide-admin-border-default max-tablet:divide-y tablet:grid-cols-3 tablet:divide-x">
        {live ? (
          <Figure
            label={t('workingNow')}
            loading={overview.isPending}
            value={String(data?.attendance?.workingNow ?? 0)}
            target={t('ofMembers', { count: team.members.length })}
            caption={
              data?.attendance ? (
                <span className="flex flex-col gap-6">
                  <StatusBar segments={availability.segments(data)} label={t('todayLabel')} />
                  {t('todayCaption', {
                    onBreak: data.attendance.onBreak,
                    notStarted: data.attendance.notStartedToday,
                    onLeave: data.leave?.onLeaveToday ?? 0,
                  })}
                </span>
              ) : undefined
            }
          />
        ) : null}
        {data?.overtimeMinutesThisWeek !== undefined || overview.isPending ? (
          <Figure
            label={t('overtime')}
            loading={overview.isPending}
            value={signed(data?.overtimeMinutesThisWeek ?? 0)}
            caption={t('overtimeCaption', { rule })}
          />
        ) : null}
        {leave ? (
          <Figure
            label={t('leaveNext7')}
            loading={overview.isPending}
            value={String(data?.leave?.onLeaveNext7Days ?? 0)}
            caption={t('leaveToday', { count: data?.leave?.onLeaveToday ?? 0 })}
          />
        ) : null}
      </dl>
    </Card>
  );
}

/** The backend's open problems and requests for this team, each linking to where it is handled. */
function Attention({ team }: { team: Team }) {
  const t = useTranslations('teams.detail.attention');
  const overview = useTeamOverview(team.id);
  const data = overview.data;
  const items: {
    key: string;
    icon: ReactNode;
    count: number;
    label: string;
    href: Route;
    danger?: boolean;
  }[] = data
    ? [
        {
          key: 'missing',
          icon: <AlarmClockOff strokeWidth={1.75} />,
          count: data.missingClockOuts ?? 0,
          label: t('missingClockOuts', { count: data.missingClockOuts ?? 0 }),
          href: `/attendance?team=${team.id}` as Route,
          danger: true,
        },
        {
          key: 'reviews',
          icon: <MapPinned strokeWidth={1.75} />,
          count: data.attendanceReviews ?? 0,
          label: t('attendanceReviews', { count: data.attendanceReviews ?? 0 }),
          href: `/attendance?team=${team.id}` as Route,
        },
        {
          key: 'corrections',
          icon: <ClipboardCheck strokeWidth={1.75} />,
          count: data.pendingCorrections ?? 0,
          label: t('pendingCorrections', { count: data.pendingCorrections ?? 0 }),
          href: '/time-corrections' as Route,
        },
        {
          key: 'leave',
          icon: <CalendarClock strokeWidth={1.75} />,
          count: data.pendingLeaveRequests ?? 0,
          label: t('pendingLeave', { count: data.pendingLeaveRequests ?? 0 }),
          href: '/leave' as Route,
        },
      ].filter((item) => item.count > 0)
    : [];

  return (
    <Card title={t('title')} flush>
      {overview.isPending ? (
        <div className="flex flex-col gap-8 p-16">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : overview.isError ? (
        <ErrorState error={overview.error} title={t('failed')} onRetry={() => void overview.refetch()} />
      ) : items.length === 0 ? (
        <p className="px-16 py-16 fga-body-default text-admin-text-tertiary">{t('none')}</p>
      ) : (
        <ul className="divide-y divide-admin-border-default">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex items-center gap-12 px-16 py-12 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring [&>svg]:size-16 [&>svg]:shrink-0"
              >
                <span
                  aria-hidden
                  className={
                    item.danger
                      ? 'text-status-danger-text [&>svg]:size-16'
                      : 'text-status-warning-text [&>svg]:size-16'
                  }
                >
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1 fga-body-default text-text-primary">{item.label}</span>
                <ArrowRight className="text-admin-text-tertiary" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Members({ team, manage, onAssign }: { team: Team; manage: boolean; onAssign: () => void }) {
  const t = useTranslations('teams.detail.members');
  const can = useCan();
  const router = useRouter();
  const timeZone = useTimeZone() ?? 'Europe/Berlin';
  const today = todayIn(timeZone);
  const clock = useClockTime();
  const { duration, signed } = useDurationFormat();
  const errorMessage = useErrorMessage();
  const live = can('attendance.read', 'TEAM') && team.active;
  const hours = can('timesheets.read', 'TEAM');
  const leaveVisible = can('leave.read', 'TEAM') && team.active;
  const [period, setPeriod] = useState<Period>('week');
  const range = presetRange(period === 'week' ? 'thisWeek' : 'thisMonth', today);
  const status = useTeamStatus(team.id, live);
  const summary = useTimesheetSummary({ ...range, teamId: team.id, page: 0, size: 100 }, hours);
  const leaveToday = useUpcomingLeave(today, today, team.id, leaveVisible);
  const membership = useChangeMembership(team.id);
  const [removing, setRemoving] = useState<EmployeeRef | undefined>();

  const rows = useMemo<MemberRow[]>(() => {
    const supervisorIds = new Set(team.supervisors.map((s) => s.id));
    const statusById = new Map((status.data?.items ?? []).map((s) => [s.employee.id, s]));
    const summaryById = new Map((summary.data?.items ?? []).map((s) => [s.employee.id, s]));
    const away = new Set(
      (leaveToday.data?.items ?? [])
        .filter((r) => r.status === 'APPROVED' && r.startDate <= today && r.endDate >= today)
        .map((r) => r.employee.id),
    );
    return team.members.map((member) => ({
      member,
      supervisor: supervisorIds.has(member.id),
      status: statusById.get(member.id),
      onLeaveToday: away.has(member.id),
      summary: summaryById.get(member.id),
    }));
  }, [team, status.data, summary.data, leaveToday.data, today]);

  const columns = useMemo(() => {
    const helper = dataTableColumns<MemberRow>();
    const list = [
      helper.display({
        id: 'employee',
        header: t('employee'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => (
          <Link
            href={recordRoutes.employee(row.original.member.id)}
            className="block rounded-cell outline-none focus-visible:shadow-focus-ring"
            onClick={(event) => event.stopPropagation()}
          >
            <PersonCell
              name={row.original.member.displayName}
              secondary={
                row.original.supervisor
                  ? `${row.original.member.employeeNumber} · ${t('supervisor')}`
                  : row.original.member.employeeNumber
              }
            />
          </Link>
        ),
      }),
    ];
    if (live) {
      list.push(
        helper.display({
          id: 'status',
          header: t('status'),
          cell: ({ row }) => <MemberState row={row.original} />,
        }),
        helper.display({
          id: 'clockIn',
          header: t('clockIn'),
          meta: { align: 'right' },
          cell: ({ row }) =>
            row.original.status?.sessionStartedAt ? (
              <span className="tabular-nums">{clock(row.original.status.sessionStartedAt)}</span>
            ) : (
              <EmptyValue label={t('notClockedIn')} />
            ),
        }),
        helper.display({
          id: 'today',
          header: t('today'),
          meta: { align: 'right' },
          cell: ({ row }) =>
            row.original.status ? (
              <span className="tabular-nums">{duration(row.original.status.todayWorkedMinutes)}</span>
            ) : (
              <EmptyValue label={t('notAvailable')} />
            ),
        }),
      );
    }
    if (hours) {
      list.push(
        helper.display({
          id: 'period',
          header: period === 'week' ? t('thisWeek') : t('thisMonth'),
          meta: { className: 'min-w-40' },
          cell: ({ row }) => {
            const s = row.original.summary;
            if (summary.isPending) return <Skeleton className="h-16 w-full" />;
            if (!s) return <EmptyValue label={t('notAvailable')} />;
            return (
              <div className="flex min-w-0 flex-col gap-4">
                <span className="tabular-nums">
                  <span className="fga-body-strong text-text-primary">{duration(s.workedMinutes)}</span>
                  <span className="text-admin-text-tertiary"> / {duration(s.targetMinutes)}</span>
                </span>
                <Meter
                  ratio={progressRatio(s.workedMinutes, s.targetMinutes)}
                  label={t('progressLabel', {
                    name: row.original.member.displayName,
                    worked: duration(s.workedMinutes),
                    target: duration(s.targetMinutes),
                  })}
                />
                {s.creditedMinutes > 0 ? (
                  <span className="fga-caption text-admin-text-tertiary">
                    {t('credited', { time: duration(s.creditedMinutes) })}
                  </span>
                ) : null}
              </div>
            );
          },
        }),
        helper.display({
          id: 'overtime',
          header: t('overtime'),
          meta: { align: 'right' },
          cell: ({ row }) =>
            row.original.summary ? (
              <span
                className={
                  row.original.summary.overtimeMinutes > 0
                    ? 'text-status-warning-text tabular-nums'
                    : 'tabular-nums'
                }
              >
                {signed(row.original.summary.overtimeMinutes)}
              </span>
            ) : (
              <EmptyValue label={t('notAvailable')} />
            ),
        }),
        helper.display({
          id: 'issues',
          header: t('issues'),
          cell: ({ row }) =>
            row.original.summary && row.original.summary.openIssues > 0 ? (
              <StatusMark tone="warning">
                {t('openIssues', { count: row.original.summary.openIssues })}
              </StatusMark>
            ) : (
              <EmptyValue label={t('noIssues')} />
            ),
        }),
      );
    }
    return helper.columns(list);
  }, [clock, duration, hours, live, period, signed, summary.isPending, t]);

  const confirmRemove = async () => {
    if (!removing) return;
    const result = await membership.mutateAsync({ removeMembers: [removing.id] });
    const failure = result.failed[0];
    if (failure) notify.error(errorMessage(failure.error));
    else notify.success(t('removed', { name: removing.displayName, team: team.name }));
    setRemoving(undefined);
  };

  const failed = [status, summary].find((q) => q.isError);

  return (
    <Card
      title={t('title')}
      description={t('count', { count: team.members.length })}
      actions={
        hours ? (
          <SegmentedControl<Period>
            size="small"
            aria-label={t('period')}
            value={period}
            onValueChange={setPeriod}
            options={[
              { value: 'week', label: t('week') },
              { value: 'month', label: t('month') },
            ]}
          />
        ) : undefined
      }
      flush
    >
      {failed ? (
        <div className="border-b border-admin-border-default">
          <ErrorState error={failed.error} title={t('failed')} onRetry={() => void failed.refetch()} />
        </div>
      ) : null}
      <DataTable<MemberRow>
        label={t('title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.member.id}
        status="success"
        fetching={status.isFetching || summary.isFetching}
        stickyHeader={false}
        onRowClick={(row) =>
          router.push(
            hours ? recordRoutes.employeeHours(row.member.id, today) : recordRoutes.employee(row.member.id),
          )
        }
        rowActions={(row) => (
          <>
            <MenuItem asChild>
              <Link href={recordRoutes.employee(row.member.id)}>{t('openProfile')}</Link>
            </MenuItem>
            {hours ? (
              <MenuItem asChild>
                <Link href={recordRoutes.employeeHours(row.member.id, today)}>{t('openHours')}</Link>
              </MenuItem>
            ) : null}
            {manage ? (
              <>
                <MenuSeparator />
                <MenuItem danger onSelect={() => setRemoving(row.member)}>
                  {t('remove')}
                </MenuItem>
              </>
            ) : null}
          </>
        )}
        empty={
          <EmptyState
            icon={<UsersRound strokeWidth={1.75} />}
            title={t('emptyTitle')}
            actions={
              manage && team.active ? (
                <Button icon={<UserPlus strokeWidth={1.75} />} onClick={onAssign}>
                  {t('assign')}
                </Button>
              ) : undefined
            }
          >
            {t('emptyBody')}
          </EmptyState>
        }
      />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => (open ? undefined : setRemoving(undefined))}
        tone="danger"
        title={t('removeTitle', { name: removing?.displayName ?? '' })}
        confirmLabel={t('remove')}
        confirmVariant="danger"
        pending={membership.isPending}
        onConfirm={() => void confirmRemove()}
      >
        {t('removeBody', { team: team.name })}
      </ConfirmDialog>
    </Card>
  );
}

/** Live state from the backend, or approved leave today; a missing clock-out from an earlier day is marked. */
function MemberState({ row }: { row: MemberRow }) {
  const t = useTranslations('teams.detail.members');
  const day = useDayFormat();
  const s = row.status;
  const missing = s?.openIssues.find((issue) => issue.type === 'MISSING_CLOCK_OUT');
  return (
    <div className="flex flex-col items-start gap-4">
      {s?.state === 'WORKING' ? (
        <StatusBadge status="WORKING" />
      ) : s?.state === 'ON_BREAK' ? (
        <StatusBadge status="ON_BREAK" />
      ) : row.onLeaveToday ? (
        <StatusBadge status="ON_LEAVE" />
      ) : s && s.todayWorkedMinutes > 0 ? (
        <StatusBadge status="FINISHED" />
      ) : s ? (
        <StatusMark tone="neutral" hollow>
          {t('notWorking')}
        </StatusMark>
      ) : (
        <EmptyValue label={t('notAvailable')} />
      )}
      {missing ? (
        <StatusMark tone="danger">{t('missingClockOut', { date: day.short(missing.date) })}</StatusMark>
      ) : null}
    </div>
  );
}

function DetailsCard({ team }: { team: Team }) {
  const t = useTranslations('teams.detail.details');
  const day = useDayFormat();
  const timeZone = useTimeZone() ?? 'Europe/Berlin';
  return (
    <Card title={t('title')}>
      <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-16 gap-y-12 fga-body-default tablet:grid-cols-[max-content_minmax(0,1fr)] tablet:gap-x-32">
        <dt className="text-admin-text-tertiary">{t('supervisors')}</dt>
        <dd className="min-w-0 text-text-primary">
          {team.supervisors.length === 0 ? (
            <EmptyValue label={t('none')} />
          ) : (
            <ul className="flex flex-col gap-4">
              {team.supervisors.map((s) => (
                <li key={s.id}>
                  <Link
                    href={recordRoutes.employee(s.id)}
                    className="rounded-control text-text-accent outline-none hover:underline focus-visible:shadow-focus-ring"
                  >
                    {s.displayName}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </dd>
        <dt className="text-admin-text-tertiary">{t('members')}</dt>
        <dd className="text-text-primary tabular-nums">{team.members.length}</dd>
        <dt className="text-admin-text-tertiary">{t('description')}</dt>
        <dd className="min-w-0 break-words text-text-primary">
          {team.description ?? <EmptyValue label={t('none')} />}
        </dd>
        <dt className="text-admin-text-tertiary">{t('created')}</dt>
        <dd className="text-text-primary tabular-nums">
          {day.medium(localDateOf(team.createdAt, timeZone))}
        </dd>
        <dt className="text-admin-text-tertiary">{t('updated')}</dt>
        <dd className="text-text-primary tabular-nums">
          {day.medium(localDateOf(team.updatedAt, timeZone))}
        </dd>
      </dl>
    </Card>
  );
}

function DeleteDialog({
  team,
  open,
  onOpenChange,
  onDeactivate,
}: {
  team: Team;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Offered instead when the team still has members (the backend refuses to delete it then). */
  onDeactivate: () => void;
}) {
  const t = useTranslations('teams.detail.deleteDialog');
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const remove = useDeleteTeam();
  const hasMembers = team.members.length > 0;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={t('title', { team: team.name })}
      confirmLabel={hasMembers ? (team.active ? t('deactivateInstead') : t('close')) : t('confirm')}
      confirmVariant={hasMembers ? 'outline' : 'danger'}
      pending={remove.isPending}
      onConfirm={() => {
        if (hasMembers) {
          if (team.active) onDeactivate();
          else onOpenChange(false);
          return;
        }
        remove.mutate(team.id, {
          onSuccess: () => {
            notify.success(t('deleted', { team: team.name }));
            router.push('/teams');
          },
          onError: (error) => {
            if (error instanceof ApiError && error.isConflict) notify.error(t('hasMembers'));
            else notify.error(errorMessage(error));
          },
        });
      }}
    >
      {hasMembers ? t('hasMembersBody', { count: team.members.length }) : t('body')}
    </ConfirmDialog>
  );
}

function ActiveDialog({
  team,
  open,
  onOpenChange,
}: {
  team: Team;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('teams.detail.activeDialog');
  const errorMessage = useErrorMessage();
  const update = useUpdateTeam(team.id);
  const [stale, setStale] = useState(false);
  const deactivating = team.active;
  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        tone={deactivating ? 'warning' : 'neutral'}
        icon={deactivating ? <PowerOff strokeWidth={1.75} /> : <Power strokeWidth={1.75} />}
        title={
          deactivating ? t('deactivateTitle', { team: team.name }) : t('activateTitle', { team: team.name })
        }
        confirmLabel={deactivating ? t('deactivate') : t('activate')}
        confirmVariant={deactivating ? 'destructive' : 'primary'}
        pending={update.isPending}
        onConfirm={() =>
          update.mutate(
            {
              name: team.name,
              ...(team.description ? { description: team.description } : {}),
              active: !team.active,
              version: team.version,
            },
            {
              onSuccess: (saved) => {
                notify.success(
                  saved.active
                    ? t('activated', { team: saved.name })
                    : t('deactivated', { team: saved.name }),
                );
                onOpenChange(false);
              },
              onError: (error) => {
                if (error instanceof ApiError && error.isConflict) setStale(true);
                else notify.error(errorMessage(error));
              },
            },
          )
        }
      >
        {deactivating ? t('deactivateBody') : t('activateBody')}
      </ConfirmDialog>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}

function DetailSkeleton() {
  const t = useTranslations('common');
  return (
    <PageBody>
      <div role="status" aria-label={t('loading')} className="flex flex-col gap-24">
        <div className="flex flex-col gap-8">
          <Skeleton className="h-28 w-1/3" />
          <Skeleton className="h-16 w-1/2" />
        </div>
        <Skeleton className="h-120 w-full" />
        <div className="grid gap-card-gap desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)]">
          <Skeleton className="h-120 w-full" />
          <Skeleton className="h-120 w-full" />
        </div>
      </div>
    </PageBody>
  );
}
