'use client';

import { AlarmClockOff, ChevronLeft, ChevronRight, ClipboardList, MapPinned } from 'lucide-react';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { StatusBar } from '@/components/data/Stat';
import { DatePicker } from '@/components/date/DatePicker';
import { addDaysIso, isIsoDate, todayIn } from '@/components/date/dates';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState, NoResults } from '@/components/feedback/States';
import { StatusBadge, StatusMark } from '@/components/feedback/StatusBadge';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { EmptyValue, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { ChoiceFilter } from '../employees/ChoiceFilter';
import { useQueryParams, useSearchParam } from '../employees/useQueryParams';
import { useTeamOptions, useTeamOverview } from '../teams/api';
import { useAvailability } from '../teams/availability';
import { useClockTime, useDayFormat, useDurationFormat } from '../working-hours/format';
import {
  type AttendanceEvent,
  isSystemStop,
  useAttendanceEvents,
  useAttendanceMap,
  useAttendanceStatus,
  useAttendanceEvent,
} from './api';
import { LocationInfo } from './LocationInfo';
import { AttendanceMapView } from './MapView';
import { ReviewQueue } from './ReviewQueue';
import {
  type DayRow,
  matchesFilter,
  matchesSearch,
  sessionDayOf,
  sessionRows,
  type StateFilter,
  todayRows,
} from './rows';
import { SessionDrawer } from './SessionDrawer';
import { localDateOf } from './time';

const STATUS_PAGE_SIZE = 100;
const TODAY_FILTERS: readonly StateFilter[] = ['working', 'notWorking', 'finished', 'missing', 'review'];
const DAY_FILTERS: readonly StateFilter[] = ['finished', 'missing', 'review'];
const LIVE_FLAGS = ['BREAK_DUE', 'OVERTIME', 'NEAR_LIMIT', 'LIMIT_CHECK'] as const;
const SYSTEM_STOP_LOOKBACK_MS = 60_000;

type View = 'table' | 'map';

/**
 * Attendance (06): who is working today and where they clocked in, any earlier day's sessions, the events waiting
 * for review, and the map of recorded points. A row opens the session drawer; `?event={id}` opens it on that
 * event's day.
 */
export function AttendancePage() {
  const t = useTranslations('attendance');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('attendance.read', 'TEAM')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('attendance')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Attendance />;
}

function Attendance() {
  const t = useTranslations('attendance');
  const params = useQueryParams();
  const viewerZone = useTimeZone() ?? 'Europe/Berlin';
  const today = todayIn(viewerZone);
  const dateParam = params.get('date');
  const date = dateParam && isIsoDate(dateParam) && dateParam <= today ? dateParam : today;
  const isToday = date === today;
  const view: View = params.get('view') === 'map' ? 'map' : 'table';
  const teamId = params.get('team');
  const drawerEmployee = params.get('employee');
  const drawerDay = params.get('day');
  const eventId = params.get('event');

  const setDate = (next: string) => params.set({ date: next === today ? undefined : next, page: undefined });
  const closeDrawer = () => params.set({ employee: undefined, day: undefined, event: undefined });

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <div className="flex flex-wrap items-center gap-8">
            <div className="flex items-center gap-4">
              <IconButton
                variant="outline"
                size="large"
                label={t('previousDay')}
                icon={<ChevronLeft strokeWidth={1.75} />}
                onClick={() => setDate(addDaysIso(date, -1))}
              />
              <DatePicker
                aria-label={t('date')}
                value={date}
                onValueChange={setDate}
                isDisabled={(day) => day > today}
                className="w-(--container-setting-number-wide)"
              />
              <IconButton
                variant="outline"
                size="large"
                label={t('nextDay')}
                icon={<ChevronRight strokeWidth={1.75} />}
                onClick={() => setDate(addDaysIso(date, 1))}
                disabled={isToday}
              />
              <Button size="large" variant="ghost" onClick={() => setDate(today)} disabled={isToday}>
                {t('today')}
              </Button>
            </div>
            <SegmentedControl<View>
              aria-label={t('viewLabel')}
              value={view}
              onValueChange={(next) => params.set({ view: next === 'table' ? undefined : next })}
              options={[
                { value: 'table', label: t('views.table') },
                { value: 'map', label: t('views.map') },
              ]}
            />
          </div>
        }
      />
      <ConnectionBanner />
      {isToday ? (
        <TodayStrip teamId={teamId} onFilter={(show) => params.set({ show, view: undefined })} />
      ) : null}
      {view === 'map' ? (
        <AttendanceMapView date={date} teamId={teamId} onTeamChange={(team) => params.set({ team })} />
      ) : (
        <>
          <ReviewQueue
            onOpen={(event) =>
              params.set({ employee: undefined, day: undefined, event: event.id }, { push: true })
            }
          />
          <DayTable date={date} isToday={isToday} teamId={teamId} />
        </>
      )}
      {eventId ? (
        <EventDrawer eventId={eventId} onClose={closeDrawer} />
      ) : drawerEmployee && drawerDay && isIsoDate(drawerDay) ? (
        <SessionDrawer
          employeeId={drawerEmployee}
          date={drawerDay}
          open
          onOpenChange={(open) => (open ? undefined : closeDrawer())}
        />
      ) : null}
    </PageBody>
  );
}

/** Today's picture from the backend's counts: the availability bar, and the problems that need someone. */
function TodayStrip({
  teamId,
  onFilter,
}: {
  teamId: string | undefined;
  onFilter: (show: StateFilter) => void;
}) {
  const t = useTranslations('attendance.strip');
  const availability = useAvailability();
  const overview = useTeamOverview(teamId);
  const data = overview.data;

  if (overview.isError) {
    return (
      <Card>
        <ErrorState error={overview.error} title={t('failed')} onRetry={() => void overview.refetch()} />
      </Card>
    );
  }
  const missing = data?.missingClockOuts ?? 0;
  const reviews = data?.attendanceReviews ?? 0;
  return (
    <Card flush>
      <div className="grid divide-admin-border-default max-desktop:divide-y desktop:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] desktop:divide-x">
        <div className="flex min-w-0 flex-col gap-12 p-16 tablet:p-20">
          {overview.isPending || !data?.attendance ? (
            <>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-16 w-2/3" />
            </>
          ) : (
            <>
              <StatusBar segments={availability.segments(data)} label={t('todayLabel')} />
              <ul className="flex flex-wrap gap-x-20 gap-y-8">
                {availability.segments(data).map((segment) => (
                  <li key={segment.key} className="flex items-baseline gap-6">
                    <span
                      aria-hidden
                      className={`size-8 shrink-0 self-center rounded-full ${segment.className}`}
                    />
                    <span className="fga-heading-section text-text-primary tabular-nums">
                      {segment.value}
                    </span>
                    <span className="fga-body-default text-admin-text-tertiary">{segment.label}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <Problem
          icon={<AlarmClockOff strokeWidth={1.75} />}
          loading={overview.isPending}
          count={missing}
          label={t('missing', { count: missing })}
          none={t('missingNone')}
          tone="danger"
          action={t('show')}
          onClick={() => onFilter('missing')}
        />
        <Problem
          icon={<MapPinned strokeWidth={1.75} />}
          loading={overview.isPending}
          count={reviews}
          label={t('reviews', { count: reviews })}
          none={t('reviewsNone')}
          tone="warning"
          action={t('show')}
          onClick={() => onFilter('review')}
        />
      </div>
    </Card>
  );
}

function Problem({
  icon,
  loading,
  count,
  label,
  none,
  tone,
  action,
  onClick,
}: {
  icon: React.ReactNode;
  loading: boolean;
  count: number;
  label: string;
  none: string;
  tone: 'danger' | 'warning';
  action: string;
  onClick: () => void;
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-8 p-16 tablet:p-20">
        <Skeleton className="h-28 w-1/3" />
        <Skeleton className="h-16 w-2/3" />
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-12 p-16 tablet:p-20">
      <span
        aria-hidden
        className={
          count === 0
            ? 'text-admin-text-tertiary [&_svg]:size-16'
            : tone === 'danger'
              ? 'text-status-danger-text [&_svg]:size-16'
              : 'text-status-warning-text [&_svg]:size-16'
        }
      >
        {icon}
      </span>
      <p className="min-w-0 flex-1 fga-body-default text-text-primary">{count === 0 ? none : label}</p>
      {count > 0 ? (
        <Button size="small" onClick={onClick}>
          {action}
        </Button>
      ) : null}
    </div>
  );
}

function DayTable({ date, isToday, teamId }: { date: string; isToday: boolean; teamId: string | undefined }) {
  const t = useTranslations('attendance');
  const params = useQueryParams();
  const clock = useClockTime();
  const day = useDayFormat();
  const { duration } = useDurationFormat();
  const teams = useTeamOptions();
  const page = params.getNumber('page', 0);
  const showParam = params.get('show') as StateFilter | undefined;
  const filters = isToday ? TODAY_FILTERS : DAY_FILTERS;
  const show = showParam && filters.includes(showParam) ? showParam : undefined;
  const { text, setText, applied: search } = useSearchParam(params);
  const status = useAttendanceStatus(teamId, page, STATUS_PAGE_SIZE, isToday);
  const map = useAttendanceMap(date, teamId, undefined, true, isToday);

  const all = useMemo(() => {
    if (isToday) return status.data ? todayRows(status.data.items, map.data?.items ?? [], date) : [];
    return map.data ? sessionRows(map.data.items) : [];
  }, [isToday, status.data, map.data, date]);
  const rows = useMemo(
    () => all.filter((row) => matchesFilter(row, show) && matchesSearch(row, search)),
    [all, show, search],
  );
  const source = isToday ? status : map;
  const loadStatus = source.isPending ? 'pending' : source.isError ? 'error' : 'success';

  const columns = useMemo(() => {
    const helper = dataTableColumns<DayRow>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('columns.employee'),
        meta: { className: 'min-w-48' },
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.employee.employeeNumber}
          />
        ),
      }),
      helper.display({
        id: 'team',
        header: t('columns.team'),
        cell: ({ row }) => row.original.team?.name ?? <EmptyValue label={t('noTeam')} />,
      }),
      helper.display({
        id: 'jobSite',
        header: t('columns.jobSite'),
        cell: ({ row }) => row.original.jobSite?.name ?? <EmptyValue label={t('noJobSite')} />,
      }),
      helper.display({
        id: 'clockIn',
        header: t('columns.clockIn'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.clockIn ? (
            <span className="tabular-nums">{clock(row.original.clockIn)}</span>
          ) : (
            <EmptyValue label={t('notClockedIn')} />
          ),
      }),
      helper.display({
        id: 'clockOut',
        header: t('columns.clockOut'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.clockOut ? (
            <span className="tabular-nums">{clock(row.original.clockOut)}</span>
          ) : row.original.state === 'MISSING_CLOCK_OUT' ? (
            <StatusMark tone="danger">{t('missingShort')}</StatusMark>
          ) : (
            <EmptyValue label={row.original.clockIn ? t('noClockOut') : t('notClockedIn')} />
          ),
      }),
      ...(isToday
        ? [
            helper.display({
              id: 'break',
              header: t('columns.break'),
              meta: { align: 'right' },
              cell: ({ row }) =>
                row.original.breakMinutes ? (
                  <span className="tabular-nums">{duration(row.original.breakMinutes)}</span>
                ) : (
                  <EmptyValue label={t('noBreak')} />
                ),
            }),
          ]
        : []),
      helper.display({
        id: 'worked',
        header: t('columns.worked'),
        meta: { align: 'right' },
        cell: ({ row }) =>
          row.original.workedMinutes ? (
            <span className="fga-body-strong tabular-nums">{duration(row.original.workedMinutes)}</span>
          ) : (
            <EmptyValue label={t('nothingWorked')} />
          ),
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        meta: { className: 'min-w-40' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-col items-start gap-4">
              {r.state === 'NOT_WORKING' ? (
                <StatusMark tone="neutral" hollow>
                  {t('notWorking')}
                </StatusMark>
              ) : r.state === 'ON_BREAK' && r.breakStartedAt ? (
                <span className="flex items-center gap-6">
                  <StatusBadge status="ON_BREAK" />
                  <span className="fga-caption text-admin-text-tertiary tabular-nums">
                    {t('since', { time: clock(r.breakStartedAt) })}
                  </span>
                </span>
              ) : (
                <StatusBadge status={r.state} />
              )}
              {r.flags
                .filter((flag): flag is (typeof LIVE_FLAGS)[number] =>
                  (LIVE_FLAGS as readonly string[]).includes(flag),
                )
                .map((flag) => (
                  <StatusMark key={flag} tone={flag === 'OVERTIME' ? 'neutral' : 'warning'}>
                    {t(`flags.${flag}`)}
                  </StatusMark>
                ))}
              {r.missingFrom ? (
                // Two short lines keep the column narrow; the caption lines up with the label after the dot.
                <span className="flex flex-col gap-2">
                  <StatusMark tone="danger">{t('missingClockOut')}</StatusMark>
                  <span className="pl-[calc(var(--spacing-8)+var(--spacing-6))] fga-caption text-admin-text-tertiary">
                    {day.short(r.missingFrom)}
                  </span>
                </span>
              ) : null}
            </div>
          );
        },
      }),
      helper.display({
        id: 'location',
        header: t('columns.location'),
        meta: { className: 'min-w-56' },
        cell: ({ row }) => {
          const { start, stop } = row.original;
          if (!start) return <EmptyValue label={t('noLocation')} />;
          const stopIssue =
            stop &&
            (stop.locationStatus !== 'CAPTURED' || stop.eventStatus !== 'ACCEPTED' || stop.syncedLate);
          return (
            <div className="flex min-w-0 flex-col gap-6">
              <LocationInfo
                location={{
                  status: start.locationStatus,
                  address: start.address,
                  accuracyMeters: start.accuracyMeters,
                }}
                eventStatus={start.eventStatus}
                syncedLate={start.syncedLate}
              />
              {stopIssue && stop ? (
                <div className="flex min-w-0 flex-col gap-2">
                  <span className="fga-caption text-admin-text-tertiary">{t('atClockOut')}</span>
                  <LocationInfo
                    location={{
                      status: stop.locationStatus,
                      address: stop.address,
                      accuracyMeters: stop.accuracyMeters,
                    }}
                    eventStatus={stop.eventStatus}
                    syncedLate={stop.syncedLate}
                  />
                </div>
              ) : null}
            </div>
          );
        },
      }),
    ]);
  }, [clock, day, duration, isToday, t]);

  const filterOptions = filters.map((value) => ({ value, label: t(`filters.${value}`) }));
  const teamOptions = (teams.data ?? []).map((team) => ({ value: team.id, label: team.name }));
  const anyFilter = Boolean(search || show || teamId);

  return (
    <DataTable<DayRow>
      label={isToday ? t('tableToday') : t('tableDay', { date: day.long(date) })}
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      status={loadStatus}
      error={source.error}
      onRetry={() => void source.refetch()}
      fetching={status.isFetching || map.isFetching}
      loadingLabel={t('loading')}
      stickyHeader={false}
      page={isToday && status.data && status.data.totalPages > 1 ? status.data : undefined}
      onPageChange={(next) => params.set({ page: next || undefined })}
      onRowClick={(row) =>
        params.set({ employee: row.employee.id, day: row.date, event: undefined }, { push: true })
      }
      toolbar={
        <FilterBar
          search={{ value: text, onValueChange: setText, label: t('search'), placeholder: t('search') }}
          filters={
            <>
              <ChoiceFilter
                label={t('filters.team')}
                value={teamId}
                options={teamOptions}
                loading={teams.isPending}
                failed={teams.isError}
                onChange={(value) => params.set({ team: value, page: undefined })}
              />
              <ChoiceFilter
                label={t('filters.status')}
                value={show}
                options={filterOptions}
                onChange={(value) => params.set({ show: value })}
              />
            </>
          }
          onClearAll={
            anyFilter
              ? () => {
                  setText('');
                  params.set({ q: undefined, show: undefined, team: undefined, page: undefined });
                }
              : undefined
          }
          actions={
            <span className="fga-caption text-admin-text-tertiary">
              {t('shown', { shown: rows.length, total: all.length })}
            </span>
          }
        />
      }
      empty={
        anyFilter ? (
          <NoResults
            query={search || undefined}
            onClear={() => {
              setText('');
              params.set({ q: undefined, show: undefined, team: undefined, page: undefined });
            }}
          />
        ) : (
          <EmptyState
            icon={<ClipboardList strokeWidth={1.75} />}
            title={isToday ? t('emptyToday') : t('emptyDay')}
          >
            {isToday ? t('emptyTodayBody') : t('emptyDayBody')}
          </EmptyState>
        )
      }
    />
  );
}

/** `?event={id}`: loads the event, then opens the drawer on its employee and day with it marked. */
function EventDrawer({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const t = useTranslations('attendance.eventLink');
  const found = useAttendanceEvent(eventId);
  if (found.isPending) {
    return (
      <div role="status" className="sr-only">
        {t('finding')}
      </div>
    );
  }
  if (found.isError || !found.data) {
    return (
      <Card className="border-status-warning">
        {found.isError ? (
          <ErrorState error={found.error} title={t('failed')} onRetry={() => void found.refetch()} />
        ) : (
          <EmptyState title={t('notFoundTitle')} actions={<Button onClick={onClose}>{t('dismiss')}</Button>}>
            {t('notFoundBody')}
          </EmptyState>
        )}
      </Card>
    );
  }
  return <FoundEventDrawer event={found.data} onClose={onClose} />;
}

/** Recent events of the employee searched for the clock-in that opened the event's session. */
const SESSION_LOOKUP_SIZE = 100;

function FoundEventDrawer({ event, onClose }: { event: AttendanceEvent; onClose: () => void }) {
  const needsStart = event.type !== 'WORK_START';
  const recent = useAttendanceEvents(
    { employeeId: event.employee.id, page: 0, size: SESSION_LOOKUP_SIZE },
    needsStart,
  );
  if (needsStart && recent.isPending) return null;
  // Without the clock-in among recent events, a system stop (at midnight after its day) falls back to the day
  // before that instant and anything else to its own day.
  const fallbackInstant = isSystemStop(event)
    ? new Date(Date.parse(event.occurredAt) - SYSTEM_STOP_LOOKBACK_MS).toISOString()
    : event.occurredAt;
  const date = sessionDayOf(event, recent.data?.items ?? []) ?? localDateOf(fallbackInstant, event.timeZone);
  return (
    <SessionDrawer
      employeeId={event.employee.id}
      date={date}
      highlightEvent={event}
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
    />
  );
}
