'use client';

import { ArrowRight, Bot } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { StatusBadge, StatusMark, type StatusTone } from '@/components/feedback/StatusBadge';
import { type MapPoint, PointMap } from '@/components/map/PointMap';
import { Drawer } from '@/components/overlay/Drawer';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { useEmployee } from '../employees/api';
import { type TimesheetDay, useEmployeeDay, type WorkSession } from '../working-hours/api';
import { useClockTime, useDayFormat, useDurationFormat } from '../working-hours/format';
import { type AttendanceEvent, isSystemStop, useAttendanceEvents } from './api';
import { LocationInfo } from './LocationInfo';
import { ResolveDialog } from './ResolveDialog';
import { localDateOf } from './time';

const SESSION_FLAG_TONES: Record<string, StatusTone> = {
  CORRECTED: 'info',
  CROSSES_MIDNIGHT: 'neutral',
  BREAK_TOO_SHORT: 'warning',
  OVER_DAILY_LIMIT: 'warning',
  NEEDS_REVIEW: 'danger',
  MISSING_CLOCK_OUT: 'danger',
};
const DAY_STATUS_TONES: Record<string, StatusTone> = {
  MISSING_CLOCK_OUT: 'danger',
  NEEDS_REVIEW: 'danger',
  INCOMPLETE: 'warning',
  CORRECTION_PENDING: 'info',
};
const REVIEW_PAGE_SIZE = 50;

/**
 * Working session (06): one employee's day as the backend recorded it: sessions with clock-in, breaks and
 * clock-out, where each was recorded, the flags, and the events waiting for review, which can be resolved here.
 */
export function SessionDrawer({
  employeeId,
  date,
  highlightEvent,
  open,
  onOpenChange,
}: {
  employeeId: string;
  date: string;
  /** Opened from `?event={id}`: this event is marked and shown even when already resolved. */
  highlightEvent?: AttendanceEvent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('attendance.drawer');
  const day = useDayFormat();
  const employee = useEmployee(employeeId);
  const dayQuery = useEmployeeDay(employeeId, date);
  const can = useCan();
  const hoursAllowed = can('timesheets.read', 'TEAM');

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      widthClassName="w-drawer-wide"
      title={t('title')}
      footer={
        <>
          <Button asChild>
            <Link href={recordRoutes.employee(employeeId)}>{t('openEmployee')}</Link>
          </Button>
          {hoursAllowed ? (
            <Button asChild variant="primary">
              <Link href={recordRoutes.employeeHours(employeeId, date)}>
                {t('openEntry')}
                <ArrowRight strokeWidth={1.75} />
              </Link>
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-20">
        <header className="flex items-start gap-12">
          <Avatar
            name={employee.data?.displayName ?? highlightEvent?.employee.displayName ?? ''}
            size="large"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {employee.isPending && !highlightEvent ? (
              <Skeleton className="h-20 w-1/2" />
            ) : (
              <p className="truncate fga-body-strong text-text-primary">
                {employee.data?.displayName ?? highlightEvent?.employee.displayName}
              </p>
            )}
            <p className="truncate fga-caption text-admin-text-tertiary">
              {[employee.data?.employeeNumber, employee.data?.team?.name, employee.data?.jobTitle]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </header>
        <h3 className="fga-heading-card text-text-primary">{day.long(date)}</h3>
        {dayQuery.isPending ? (
          <div className="flex flex-col gap-12" role="status" aria-label={t('loading')}>
            <Skeleton className="h-64" />
            <Skeleton className="h-120" />
          </div>
        ) : dayQuery.isError ? (
          <ErrorState
            error={dayQuery.error}
            title={
              dayQuery.error instanceof ApiError && dayQuery.error.status === 403 ? t('denied') : t('failed')
            }
            onRetry={() => void dayQuery.refetch()}
          />
        ) : (
          <DayDetails
            day={dayQuery.data}
            employeeId={employeeId}
            highlightEvent={highlightEvent}
            open={open}
          />
        )}
      </div>
    </Drawer>
  );
}

export function DayDetails({
  day,
  employeeId,
  highlightEvent,
  open,
}: {
  day: TimesheetDay;
  employeeId: string;
  highlightEvent?: AttendanceEvent;
  open: boolean;
}) {
  const t = useTranslations('attendance.drawer');
  const tDay = useTranslations('hours.day');
  const tLeave = useTranslations('hours.day.leave');
  const tStatus = useTranslations('common.status');
  const tCorrection = useTranslations('attendance.correctionType');
  const { duration } = useDurationFormat();
  const clock = useClockTime();
  const can = useCan();
  const canReview = can('attendance.read', 'TEAM');
  const canResolve = can('attendance.resolve', 'TEAM');
  const reviews = useAttendanceEvents(
    { employeeId, status: 'NEEDS_REVIEW', page: 0, size: REVIEW_PAGE_SIZE },
    open && canReview,
  );
  const [resolving, setResolving] = useState<AttendanceEvent>();

  // Events of this day: recorded on it, or exactly at one of its sessions' starts or ends (a system stop at
  // midnight falls on the next calendar day but ends a session of this one).
  const events = useMemo(() => {
    const instants = new Set(
      day.sessions.flatMap((s) =>
        [s.startedAt, s.endedAt].filter(Boolean).map((i) => new Date(i!).getTime()),
      ),
    );
    const list = (reviews.data?.items ?? []).filter(
      (event) =>
        localDateOf(event.occurredAt, event.timeZone) === day.date ||
        instants.has(new Date(event.occurredAt).getTime()),
    );
    if (highlightEvent && !list.some((event) => event.id === highlightEvent.id)) list.unshift(highlightEvent);
    return list;
  }, [day, reviews.data, highlightEvent]);

  const points = useMemo<MapPoint[]>(
    () =>
      day.sessions.flatMap((session) => {
        const result: MapPoint[] = [];
        const start = session.startLocation;
        if (start?.latitude !== undefined && start.longitude !== undefined) {
          result.push({
            id: `${session.id}-start`,
            latitude: start.latitude,
            longitude: start.longitude,
            kind: 'start',
            label: t('clockInAt', { time: clock(session.startedAt, day.timeZone) }),
          });
        }
        const stop = session.stopLocation;
        if (session.endedAt && stop?.latitude !== undefined && stop.longitude !== undefined) {
          result.push({
            id: `${session.id}-stop`,
            latitude: stop.latitude,
            longitude: stop.longitude,
            kind: 'stop',
            label: t('clockOutAt', { time: clock(session.endedAt, day.timeZone) }),
          });
        }
        return result;
      }),
    [day, clock, t],
  );

  return (
    <div className="flex flex-col gap-20">
      {day.statuses.length > 0 || day.leave || day.holidayName ? (
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          {day.statuses.map((status) => (
            <StatusMark key={status} tone={DAY_STATUS_TONES[status] ?? 'neutral'}>
              {tDay(`statuses.${status as 'MISSING_CLOCK_OUT'}`)}
            </StatusMark>
          ))}
          {day.leave ? (
            <StatusMark
              tone={day.leave.status === 'APPROVED' ? 'info' : 'neutral'}
              hollow={day.leave.status !== 'APPROVED'}
            >
              {tLeave(day.leave.type)} · {tStatus(day.leave.status)}
            </StatusMark>
          ) : null}
          {day.holidayName ? <StatusMark tone="neutral">{day.holidayName}</StatusMark> : null}
        </div>
      ) : null}

      {/* What waits for a decision comes first: the review queue opens the drawer here to resolve it. */}
      {canReview && (events.length > 0 || reviews.isError) ? (
        <section className="flex flex-col gap-8" aria-labelledby="drawer-review">
          <h4 id="drawer-review" className="fga-heading-card text-text-primary">
            {t('reviewTitle')}
          </h4>
          {reviews.isError ? (
            <ErrorState
              error={reviews.error}
              title={t('reviewFailed')}
              onRetry={() => void reviews.refetch()}
            />
          ) : (
            <ul className="flex flex-col divide-y divide-admin-border-default rounded-card border border-admin-border-default">
              {events.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  date={day.date}
                  highlighted={event.id === highlightEvent?.id}
                  action={
                    canResolve && event.status === 'NEEDS_REVIEW' ? (
                      <Button size="small" onClick={() => setResolving(event)}>
                        {t('resolve')}
                      </Button>
                    ) : null
                  }
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <dl className="grid grid-cols-3 divide-x divide-admin-border-default rounded-card border border-admin-border-default">
        <Figure label={t('worked')} value={duration(day.workedMinutes)} />
        <Figure label={t('breaks')} value={duration(day.breakMinutes)} />
        <Figure label={t('target')} value={duration(day.targetMinutes)} />
      </dl>

      {day.sessions.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('nothingRecorded')}</p>
      ) : (
        <ol className="flex flex-col gap-16" aria-label={t('sessions')}>
          {day.sessions.map((session, index) => (
            <SessionTimeline
              key={session.id}
              session={session}
              timeZone={day.timeZone}
              date={day.date}
              label={day.sessions.length > 1 ? t('sessionNumber', { number: index + 1 }) : undefined}
            />
          ))}
        </ol>
      )}

      {day.suggestedEndAt ? (
        <Banner tone="info" title={t('suggestedTitle')}>
          {t('suggestedBody', { time: clock(day.suggestedEndAt, day.timeZone) })}
        </Banner>
      ) : null}

      {points.length > 0 ? (
        <section aria-label={t('mapTitle')} className="flex flex-col gap-8">
          <PointMap
            label={t('mapTitle')}
            points={points}
            className="h-(--container-qr) rounded-card border border-admin-border-default"
          />
          <p className="fga-caption text-admin-text-tertiary">{t('mapNote')}</p>
        </section>
      ) : day.sessions.length > 0 ? (
        <p className="fga-caption text-admin-text-tertiary">{t('noPositions')}</p>
      ) : null}

      {day.corrections.length > 0 ? (
        <section className="flex flex-col gap-8" aria-labelledby="drawer-corrections">
          <h4 id="drawer-corrections" className="fga-heading-card text-text-primary">
            {t('correctionsTitle')}
          </h4>
          <ul className="flex flex-col divide-y divide-admin-border-default rounded-card border border-admin-border-default">
            {day.corrections.map((correction) => (
              <li key={correction.id}>
                <Link
                  href={recordRoutes.timeCorrection(correction.id)}
                  className="flex items-center justify-between gap-12 px-12 py-8 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring"
                >
                  <span className="fga-body-default text-text-primary">{tCorrection(correction.type)}</span>
                  <StatusBadge status={correction.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {resolving ? (
        <ResolveDialog
          event={resolving}
          workDate={day.date}
          suggestedEndAt={day.suggestedEndAt}
          open
          onOpenChange={(next) => (next ? undefined : setResolving(undefined))}
        />
      ) : null}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 px-12 py-8">
      <dt className="truncate fga-caption text-admin-text-tertiary">{label}</dt>
      <dd className="fga-heading-section text-text-primary tabular-nums">{value}</dd>
    </div>
  );
}

function SessionTimeline({
  session,
  timeZone,
  date,
  label,
}: {
  session: WorkSession;
  timeZone: string;
  /** The work date; times on another day (after midnight) carry their date. */
  date: string;
  label?: string;
}) {
  const t = useTranslations('attendance.drawer');
  const tFlag = useTranslations('attendance.sessionFlags');
  const { duration } = useDurationFormat();
  const clock = useClockTime();
  const dayFormat = useDayFormat();
  const missing = session.flags.includes('MISSING_CLOCK_OUT');
  const at = (instant: string) => {
    const local = localDateOf(instant, timeZone);
    const time = clock(instant, timeZone);
    return local === date ? time : t('otherDay', { day: dayFormat.short(local), time });
  };

  return (
    <li className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-x-12 gap-y-4">
        {label ? <span className="fga-label text-text-primary">{label}</span> : null}
        <span className="fga-caption text-admin-text-tertiary tabular-nums">
          {t('sessionSummary', {
            worked: duration(session.workedMinutes),
            breaks: duration(session.breakMinutes),
          })}
        </span>
        {session.jobSite ? (
          <span className="fga-caption text-admin-text-tertiary">{session.jobSite.name}</span>
        ) : null}
      </div>
      {session.flags.length > 0 ? (
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          {session.flags.map((flag) => (
            <StatusMark key={flag} tone={SESSION_FLAG_TONES[flag] ?? 'neutral'}>
              {tFlag(flag as 'CORRECTED')}
            </StatusMark>
          ))}
        </div>
      ) : null}
      <ol className="flex flex-col">
        <Step time={at(session.startedAt)} title={t('clockIn')} marker="start">
          <LocationInfo location={session.startLocation} />
        </Step>
        {session.breaks.map((period) => (
          <Step
            key={period.startedAt}
            time={period.endedAt ? `${at(period.startedAt)} – ${at(period.endedAt)}` : at(period.startedAt)}
            title={period.endedAt ? t('break') : t('onBreakSince')}
            marker="break"
          >
            <span className="fga-caption text-admin-text-tertiary">{t('breakNoLocation')}</span>
          </Step>
        ))}
        {session.endedAt && missing ? (
          <Step time={at(session.endedAt)} title={t('systemStop')} marker="missing" last>
            <span className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
              <Bot aria-hidden className="size-12 shrink-0" strokeWidth={2} />
              {t('systemStopHint')}
            </span>
          </Step>
        ) : session.endedAt ? (
          <Step time={at(session.endedAt)} title={t('clockOut')} marker="stop" last>
            <LocationInfo location={session.stopLocation} />
          </Step>
        ) : missing ? (
          <Step title={t('missingClockOut')} marker="missing" last>
            <span className="fga-caption text-admin-text-tertiary">{t('missingClockOutHint')}</span>
          </Step>
        ) : (
          <Step time={t('now')} title={t('working')} marker="open" last>
            <span className="fga-caption text-admin-text-tertiary">{t('workingHint')}</span>
          </Step>
        )}
      </ol>
    </li>
  );
}

const MARKERS = {
  start: 'bg-status-success',
  break: 'bg-status-warning',
  stop: 'bg-brand-navy dark:bg-text-primary',
  missing: 'bg-status-danger',
  open: 'border-2 border-status-success bg-surface-default',
} as const;

function Step({
  time,
  title,
  marker,
  last = false,
  children,
}: {
  time?: string;
  title: string;
  marker: keyof typeof MARKERS;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[var(--spacing-12)_minmax(0,1fr)_auto] gap-x-12">
      <span className="flex flex-col items-center pt-6">
        <span aria-hidden className={cn('size-8 shrink-0 rounded-full', MARKERS[marker])} />
        {last ? null : <span aria-hidden className="mt-4 w-px flex-1 bg-admin-border-default" />}
      </span>
      <div className={cn('flex min-w-0 flex-col gap-2', !last && 'pb-12')}>
        <span className="fga-body-strong text-text-primary">{title}</span>
        {children}
      </div>
      <span className="fga-body-default text-text-primary tabular-nums">{time}</span>
    </li>
  );
}

function EventRow({
  event,
  date,
  highlighted,
  action,
}: {
  event: AttendanceEvent;
  /** The drawer's work date; an event on another day shows its date. */
  date: string;
  highlighted: boolean;
  action: ReactNode;
}) {
  const t = useTranslations('attendance.drawer');
  const tType = useTranslations('attendance.eventType');
  const tStatus = useTranslations('attendance.eventStatus');
  const clock = useClockTime();
  const day = useDayFormat();
  const system = isSystemStop(event);
  const resolution = event.resolution;
  const eventDay = localDateOf(event.occurredAt, event.timeZone);
  const occurred = clock(event.occurredAt, event.timeZone);
  return (
    <li
      className={cn('flex flex-col gap-6 px-12 py-8', highlighted && 'bg-admin-surface-subtle')}
      aria-current={highlighted ? 'true' : undefined}
    >
      <div className="flex items-start justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="fga-body-strong text-text-primary">
            {tType(event.type)} ·{' '}
            <span className="tabular-nums">
              {eventDay === date ? occurred : t('otherDay', { day: day.short(eventDay), time: occurred })}
            </span>
          </span>
          <span className="fga-caption text-admin-text-tertiary">
            {system
              ? t('addedBySystem')
              : t('received', {
                  date: day.short(localDateOf(event.receivedAt, event.timeZone)),
                  time: clock(event.receivedAt, event.timeZone),
                })}
          </span>
        </div>
        {action ?? (
          <StatusMark
            tone={
              event.status === 'REJECTED' ? 'danger' : event.status === 'ACCEPTED' ? 'success' : 'warning'
            }
          >
            {tStatus(event.status)}
          </StatusMark>
        )}
      </div>
      {!system && (event.type === 'WORK_START' || event.type === 'WORK_STOP') ? (
        <LocationInfo location={event.location} />
      ) : null}
      {resolution ? (
        <p className="fga-caption text-admin-text-tertiary">
          {t(resolution.decision === 'ACCEPT' ? 'resolvedAccepted' : 'resolvedRejected', {
            name: resolution.resolvedByName ?? t('someone'),
            date: day.short(localDateOf(resolution.resolvedAt, event.timeZone)),
          })}
          {resolution.correctedOccurredAt
            ? ` ${t('correctedTo', { time: clock(resolution.correctedOccurredAt, event.timeZone) })}`
            : ''}
          {resolution.note ? ` “${resolution.note}”` : ''}
        </p>
      ) : null}
    </li>
  );
}
