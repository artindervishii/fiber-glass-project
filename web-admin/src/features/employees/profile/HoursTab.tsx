'use client';

import { useQueries } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { PermissionDenied } from '@/features/shell';
import { api, unwrap } from '@/lib/api/client';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { hoursKeys, useEmployeeMonth } from '../../working-hours/api';
import { progressRatio, useDayFormat, useDurationFormat } from '../../working-hours/format';
import { ReviewStatus } from '../../working-hours/ReviewStatus';
import { MonthStepper } from '../../working-hours/Steppers';
import { Meter } from '../../working-hours/WeekStrip';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

/** Employee working hours (04): the month's totals and its weeks with their review status. */
export function HoursTab() {
  const t = useTranslations('employees.hours');
  const tTabs = useTranslations('employees.profile.tabs');
  const employee = useProfileEmployee();
  const can = useCan();
  const params = useQueryParams();
  const { duration, signed } = useDurationFormat();
  const day = useDayFormat();
  const thisMonth = todayIn(employee.timeZone).slice(0, 7);
  const monthParam = params.get('month');
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : thisMonth;
  const allowed = can('timesheets.read', 'TEAM');
  const query = useEmployeeMonth(employee.id, month, allowed);
  const weeks = query.data?.weeks ?? [];
  const reviews = useQueries({
    queries: weeks.map((week) => ({
      queryKey: hoursKeys.review(employee.id, week.startDate),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        unwrap(
          api.GET('/api/v1/employees/{employeeId}/week-reviews/{weekStart}', {
            params: { path: { employeeId: employee.id, weekStart: week.startDate } },
            signal,
          }),
        ),
      enabled: allowed,
    })),
  });

  if (!allowed) return <PermissionDenied area={tTabs('hours')} headingLevel="h2" />;

  const data = query.data;
  return (
    <div className="flex flex-col gap-card-gap">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <MonthStepper
          month={month}
          current={thisMonth}
          onChange={(next) => params.set({ month: next === thisMonth ? undefined : next })}
        />
      </div>
      {query.isPending ? (
        <Skeleton className="h-120" />
      ) : query.isError || !data ? (
        <Card>
          <ErrorState error={query.error} title={t('failed')} onRetry={() => void query.refetch()} />
        </Card>
      ) : (
        <>
          <Card flush>
            <dl className="grid divide-admin-border-default max-tablet:divide-y tablet:grid-cols-4 tablet:divide-x">
              <Total
                label={t('worked')}
                value={duration(data.workedMinutes + data.creditedMinutes)}
                extra={t('ofTarget', { target: duration(data.targetMinutes) })}
                meter={progressRatio(data.workedMinutes + data.creditedMinutes, data.targetMinutes)}
              />
              <Total
                label={t('remaining')}
                value={duration(data.remainingMinutes)}
                extra={t('days', { worked: data.workedDays, total: data.workingDays })}
              />
              <Total label={t('overtime')} value={signed(data.overtimeMinutes)} />
              <Total
                label={t('breaksAndLeave')}
                value={duration(data.breakMinutes)}
                extra={
                  data.creditedMinutes > 0
                    ? t('credited', { time: duration(data.creditedMinutes) })
                    : undefined
                }
              />
            </dl>
          </Card>
          <Card title={t('weeksTitle')} flush>
            <ul className="divide-y divide-admin-border-default">
              {weeks.map((week, index) => {
                const review = reviews[index];
                return (
                  <li key={week.startDate}>
                    <Link
                      href={recordRoutes.employeeHours(employee.id, week.startDate)}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-16 gap-y-8 px-16 py-12 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring tablet:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(0,2fr)_auto]"
                    >
                      <span className="min-w-0">
                        <span className="block fga-body-strong text-text-primary">
                          {t('week', { week: week.isoWeek })}
                        </span>
                        <span className="block fga-caption text-admin-text-tertiary">
                          {day.range(week.startDate, week.endDate)}
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-col gap-4 max-tablet:order-last max-tablet:col-span-2">
                        <span className="fga-body-default text-text-primary tabular-nums">
                          {duration(week.workedMinutes + week.creditedMinutes)}
                          <span className="text-admin-text-tertiary">
                            {' '}
                            {t('ofTarget', { target: duration(week.targetMinutes) })}
                          </span>
                        </span>
                        <Meter
                          ratio={progressRatio(week.workedMinutes + week.creditedMinutes, week.targetMinutes)}
                          label={t('week', { week: week.isoWeek })}
                        />
                      </span>
                      <span className="min-w-0">
                        {review?.data ? (
                          <ReviewStatus status={review.data.status} />
                        ) : review?.isError ? (
                          <span className="fga-caption text-admin-text-tertiary">
                            {t('reviewUnavailable')}
                          </span>
                        ) : (
                          <Skeleton className="h-16 w-96" />
                        )}
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-16 text-admin-text-tertiary max-tablet:hidden"
                        strokeWidth={1.75}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

function Total({
  label,
  value,
  extra,
  meter,
}: {
  label: string;
  value: string;
  extra?: string;
  meter?: number;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-6 p-16 tablet:p-20">
      <dt className="truncate fga-label text-admin-text-tertiary">{label}</dt>
      <dd className="flex flex-col gap-6">
        <span className="flex flex-wrap items-baseline gap-x-6">
          <span className="fga-display-kpi text-text-primary tabular-nums">{value}</span>
          {extra ? (
            <span className="fga-body-default text-admin-text-tertiary tabular-nums">{extra}</span>
          ) : null}
        </span>
        {meter !== undefined ? <Meter ratio={meter} label={`${label}: ${value}`} /> : null}
      </dd>
    </div>
  );
}
