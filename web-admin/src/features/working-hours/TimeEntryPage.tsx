'use client';

import { getISOWeek } from 'date-fns';
import { CircleCheck, Clock3, MessageCircleQuestion, RotateCcw, UserRound } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTimeZone, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { isIsoDate, toDate, todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { QueueNav } from '@/features/reports/parts';
import { PageCrumbs, PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { DayDetails } from '../attendance/SessionDrawer';
import { useQueryParams } from '../employees/useQueryParams';
import { useEmployeeDay, useWeekReview, useWeekReviews, type WeekReview, weekStartOf } from './api';
import { useDayFormat, useDurationFormat } from './format';
import { ApproveDialog, ClarifyDialog } from './ReviewDialogs';
import { ReviewStatus } from './ReviewStatus';
import { WeekStepper } from './Steppers';
import { WeekStrip } from './WeekStrip';
import { useReviewRights } from './WeekReviews';
import { useOvertimeRule } from './overtimeRule';

/**
 * Time entry details (07): one employee's week (the seven days, its totals and review) and the chosen day as the
 * mobile app recorded it, with where each clock-in and clock-out was recorded and what waits for review.
 * `?date=` picks the day; the week is the one containing it.
 */
export function TimeEntryPage({ employeeId }: { employeeId: string }) {
  const t = useTranslations('hours.entry');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const params = useQueryParams();
  const zone = useTimeZone() ?? 'Europe/Berlin';
  const today = todayIn(zone);
  const dateParam = params.get('date');
  const date = dateParam && isIsoDate(dateParam) && dateParam <= today ? dateParam : today;
  const weekStart = weekStartOf(date);
  const allowed = can('timesheets.read', 'TEAM');
  const review = useWeekReview(employeeId, weekStart, allowed);
  const crumbs = [{ label: tNav('workingHours'), href: '/working-hours' }];

  if (!allowed) {
    return (
      <PageBody>
        <PageCrumbs crumbs={crumbs} />
        <PermissionDenied area={tNav('workingHours')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (review.isPending) {
    return (
      <PageBody>
        <PageCrumbs crumbs={crumbs} />
        <div className="flex flex-col gap-section-gap" role="status" aria-label={t('loading')}>
          <Skeleton className="h-48 w-1/3" />
          <Skeleton className="h-120" />
          <Skeleton className="h-(--container-dialog)" />
        </div>
      </PageBody>
    );
  }
  if (review.isError) {
    const error = review.error;
    return (
      <PageBody>
        <PageCrumbs crumbs={crumbs} />
        {error instanceof ApiError && error.status === 403 ? (
          <PermissionDenied area={tNav('workingHours')}>{t('denied')}</PermissionDenied>
        ) : error instanceof ApiError && error.code === 'NOT_FOUND' ? (
          <EmptyState
            icon={<UserRound strokeWidth={1.75} />}
            title={t('notFoundTitle')}
            actions={
              <Button asChild>
                <Link href="/working-hours">{t('back')}</Link>
              </Button>
            }
          >
            {t('notFoundBody')}
          </EmptyState>
        ) : (
          <ErrorState error={error} title={t('failed')} onRetry={() => void review.refetch()} />
        )}
      </PageBody>
    );
  }
  return <Entry review={review.data} date={date} today={today} />;
}

/** The most employees of one week the previous/next control steps through (the list's largest page). */
const WEEK_QUEUE_SIZE = 100;

function Entry({ review, date, today }: { review: WeekReview; date: string; today: string }) {
  const t = useTranslations('hours.entry');
  const tNav = useTranslations('shell.nav');
  const params = useQueryParams();
  const dayFormat = useDayFormat();
  const rights = useReviewRights();
  const employeeId = review.employee.id;
  const day = useEmployeeDay(employeeId, date);
  const [dialog, setDialog] = useState<'approve' | 'clarify'>();
  const isoWeek = getISOWeek(toDate(review.weekStart));
  // The week's employees in the list's order, so a reviewer goes from one week to the next without the list.
  const week = useWeekReviews({ weekStart: review.weekStart, page: 0, size: WEEK_QUEUE_SIZE });
  const others = week.data?.items ?? [];
  const position = others.findIndex((item) => item.employee.id === employeeId);
  const neighbour = (offset: number) => {
    const item = position >= 0 ? others[position + offset] : undefined;
    return item ? recordRoutes.employeeHours(item.employee.id, date) : undefined;
  };
  const timeZone = day.data?.timeZone ?? 'Europe/Berlin';

  const goTo = (next: string) => params.set({ date: next === today ? undefined : next });

  const crumbs = [
    { label: tNav('workingHours'), href: '/working-hours' as const },
    { label: review.employee.displayName },
  ];

  return (
    <PageBody>
      <PageCrumbs crumbs={crumbs} title={review.employee.displayName} />
      <PageHeader
        breadcrumbs={crumbs}
        title={review.employee.displayName}
        description={[review.employee.employeeNumber, review.team?.name].filter(Boolean).join(' · ')}
        actions={
          <>
            {position >= 0 ? (
              <QueueNav
                label={t('queueLabel')}
                index={position}
                total={week.data?.totalItems ?? 0}
                previous={neighbour(-1)}
                next={neighbour(1)}
              />
            ) : null}
            <Button asChild>
              <Link href={recordRoutes.employee(employeeId)}>
                <UserRound strokeWidth={1.75} />
                {t('openEmployee')}
              </Link>
            </Button>
            {rights.canClarify(review) ? (
              <Button
                icon={<MessageCircleQuestion strokeWidth={1.75} />}
                onClick={() => setDialog('clarify')}
              >
                {t('clarify')}
              </Button>
            ) : null}
            {rights.canApproveWeek(review) ? (
              <Button
                variant="primary"
                icon={<CircleCheck strokeWidth={1.75} />}
                onClick={() => setDialog('approve')}
              >
                {t('approve')}
              </Button>
            ) : null}
          </>
        }
      />

      <section aria-label={t('weekLabel', { week: isoWeek })} className="flex flex-col gap-12">
        <div className="flex flex-wrap items-center justify-between gap-12">
          <WeekStepper
            weekStart={review.weekStart}
            isoWeek={isoWeek}
            current={weekStartOf(today)}
            onChange={(monday) => goTo(monday)}
            noLaterThanCurrent
          />
          <ReviewStatus status={review.status} />
        </div>
        <WeekStrip
          days={review.days}
          timeZone={timeZone}
          selected={date}
          label={t('weekDays', { week: isoWeek })}
          hrefFor={(d) => recordRoutes.employeeHours(employeeId, d)}
        />
      </section>

      <div className="grid items-start gap-card-gap desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)]">
        <Card
          title={dayFormat.long(date)}
          actions={
            <Button asChild size="small" variant="ghost">
              <Link href={attendanceDay(employeeId, date)}>
                <Clock3 strokeWidth={1.75} />
                {t('openAttendance')}
              </Link>
            </Button>
          }
        >
          {day.isPending ? (
            <div className="flex flex-col gap-12" role="status" aria-label={t('loadingDay')}>
              <Skeleton className="h-64" />
              <Skeleton className="h-120" />
            </div>
          ) : day.isError ? (
            <ErrorState error={day.error} title={t('dayFailed')} onRetry={() => void day.refetch()} />
          ) : (
            <DayDetails day={day.data} employeeId={employeeId} open />
          )}
        </Card>
        <WeekReviewCard review={review} />
      </div>

      {dialog === 'approve' ? (
        <ApproveDialog
          reviews={[review]}
          isoWeek={isoWeek}
          onOpenChange={(open) => (open ? undefined : setDialog(undefined))}
        />
      ) : null}
      {dialog === 'clarify' ? (
        <ClarifyDialog review={review} onOpenChange={(open) => (open ? undefined : setDialog(undefined))} />
      ) : null}
    </PageBody>
  );
}

/** The week's totals and its review: status, the open question, why it was reopened, and the history. */
function WeekReviewCard({ review }: { review: WeekReview }) {
  const t = useTranslations('hours.entry.review');
  const rule = useOvertimeRule();
  const tAction = useTranslations('hours.entry.review.action');
  const tReason = useTranslations('hours.entry.review.reopenReason');
  const dayFormat = useDayFormat();
  const { duration, signed } = useDurationFormat();
  const viewerZone = useTimeZone() ?? 'Europe/Berlin';
  const at = (instant: string) => dayFormat.short(todayIn(viewerZone, new Date(instant)));
  const history = review.history.toReversed();

  return (
    <Card title={t('title')}>
      <div className="flex flex-col gap-16">
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-16 gap-y-8 fga-body-default">
          <dt className="text-admin-text-tertiary">{t('worked')}</dt>
          <dd className="text-right fga-body-strong text-text-primary tabular-nums">
            {t('ofTarget', {
              worked: duration(review.workedMinutes),
              target: duration(review.targetMinutes),
            })}
          </dd>
          {review.creditedMinutes > 0 ? (
            <>
              <dt className="text-admin-text-tertiary">{t('credited')}</dt>
              <dd className="text-right text-text-primary tabular-nums">
                {duration(review.creditedMinutes)}
              </dd>
            </>
          ) : null}
          <dt className="text-admin-text-tertiary">{t('overtime')}</dt>
          <dd className="text-right text-text-primary tabular-nums">{signed(review.overtimeMinutes)}</dd>
          <dt className="text-admin-text-tertiary">{t('missing')}</dt>
          <dd
            className={
              review.missingMinutes > 0
                ? 'text-right text-status-danger-text tabular-nums'
                : 'text-right text-text-primary tabular-nums'
            }
          >
            {duration(review.missingMinutes)}
          </dd>
          <dt className="text-admin-text-tertiary">{t('breaks')}</dt>
          <dd className="text-right text-text-primary tabular-nums">{duration(review.breakMinutes)}</dd>
        </dl>
        <p className="fga-caption text-admin-text-tertiary">{t('overtimeRule', { rule })}</p>

        {review.pendingCorrectionDays > 0 ? (
          <Banner tone="info" title={t('pendingTitle', { count: review.pendingCorrectionDays })}>
            {t('pendingBody')}
          </Banner>
        ) : null}
        {review.status === 'REOPENED' && review.reopenedAt ? (
          <Banner tone="info" title={t('reopenedTitle', { date: at(review.reopenedAt) })}>
            {review.reopenReason ? tReason(review.reopenReason) : t('reopenedBody')}
          </Banner>
        ) : null}
        {review.status === 'CLARIFICATION_REQUESTED' && review.message ? (
          <Banner tone="warning" title={t('questionTitle')}>
            {review.message}
          </Banner>
        ) : null}
        {!review.weekComplete ? <p className="fga-caption text-admin-text-tertiary">{t('running')}</p> : null}

        <section className="flex flex-col gap-8 border-t border-admin-border-default pt-16">
          <h3 className="fga-label text-text-primary">{t('history')}</h3>
          {history.length === 0 ? (
            <p className="fga-body-default text-admin-text-tertiary">{t('historyEmpty')}</p>
          ) : (
            <ol className="flex flex-col gap-12">
              {history.map((entry) => (
                <li key={`${entry.action}-${entry.at}`} className="flex gap-8">
                  <span aria-hidden className="mt-2 text-admin-text-tertiary [&_svg]:size-16">
                    {entry.action === 'APPROVED' ? (
                      <CircleCheck strokeWidth={1.75} />
                    ) : entry.action === 'REOPENED' ? (
                      <RotateCcw strokeWidth={1.75} />
                    ) : (
                      <MessageCircleQuestion strokeWidth={1.75} />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-col gap-2">
                    <span className="fga-body-strong text-text-primary">{tAction(entry.action)}</span>
                    <span className="fga-caption text-admin-text-tertiary">
                      {t('by', { name: entry.byName ?? t('system'), date: at(entry.at) })}
                    </span>
                    {entry.reopenReason ? (
                      <span className="fga-caption text-admin-text-secondary">
                        {tReason(entry.reopenReason)}
                      </span>
                    ) : null}
                    {entry.message ? (
                      <span className="fga-body-default text-admin-text-secondary">{entry.message}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </Card>
  );
}

/** The attendance page with this employee's day open in the session drawer. */
function attendanceDay(employeeId: string, date: string) {
  const query = new URLSearchParams({ employee: employeeId, day: date });
  return `/attendance?${query.toString()}` as Route;
}
