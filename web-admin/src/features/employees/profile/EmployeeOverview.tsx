'use client';

import { ArrowRight, CalendarDays, History, Pencil } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useTeamOptions } from '../../teams/api';
import { useEmployeeMonth, useEmployeeWeek } from '../../working-hours/api';
import { progressRatio, useDayFormat, useDurationFormat } from '../../working-hours/format';
import { Meter, WeekStrip } from '../../working-hours/WeekStrip';
import { type Employee, useLeaveBalance, usePendingCorrections, usePendingLeaveRequests } from '../api';
import { AccountCard } from './AccountCard';
import { useOpenEdit, useProfileEmployee } from './ProfileContext';

/** Employee overview (04): this week and month, leave left, the week's days, open requests, details and access. */
export function EmployeeOverview() {
  const employee = useProfileEmployee();
  const can = useCan();
  const canHours = can('timesheets.read', 'TEAM');
  const canLeave = can('leave.read', 'TEAM');
  const canCorrections = can('corrections.read', 'TEAM');

  return (
    <div className="flex flex-col gap-card-gap">
      {canHours || canLeave ? <Summary employee={employee} hours={canHours} leave={canLeave} /> : null}
      {canHours ? <WeekCard employee={employee} /> : null}
      <div className="grid items-start gap-card-gap desktop:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-card-gap">
          {canCorrections || canLeave ? (
            <PendingRequests employee={employee} corrections={canCorrections} leave={canLeave} />
          ) : null}
          <AccountCard employee={employee} />
        </div>
        <DetailsCard employee={employee} />
      </div>
    </div>
  );
}

/** One card with the figures that matter, divided rather than split into look-alike tiles. */
function Summary({ employee, hours, leave }: { employee: Employee; hours: boolean; leave: boolean }) {
  const t = useTranslations('employees.overview');
  const { duration, signed } = useDurationFormat();
  const day = useDayFormat();
  const today = todayIn(employee.timeZone);
  const week = useEmployeeWeek(employee.id, today, hours);
  const month = useEmployeeMonth(employee.id, today.slice(0, 7), hours);
  const balance = useLeaveBalance(employee.id, Number(today.slice(0, 4)), leave);
  const failed = [week, month, balance].find((query) => query.isError);

  if (failed) {
    return (
      <Card>
        <ErrorState error={failed.error} title={t('summaryFailed')} onRetry={() => void failed.refetch()} />
      </Card>
    );
  }

  return (
    <Card flush>
      <dl className="grid divide-admin-border-default max-tablet:divide-y tablet:grid-cols-2 tablet:divide-x desktop:grid-cols-4">
        {hours ? (
          <>
            <Figure
              label={t('thisWeek')}
              loading={week.isPending}
              value={week.data ? duration(week.data.workedMinutes + week.data.creditedMinutes) : ''}
              target={week.data ? t('ofTarget', { target: duration(week.data.targetMinutes) }) : undefined}
              meter={
                week.data
                  ? progressRatio(
                      week.data.workedMinutes + week.data.creditedMinutes,
                      week.data.targetMinutes,
                    )
                  : undefined
              }
              caption={
                week.data
                  ? t('workingDays', { worked: week.data.workedDays, total: week.data.workingDays })
                  : undefined
              }
            />
            <Figure
              label={day.month(`${today.slice(0, 7)}-01`)}
              loading={month.isPending}
              value={month.data ? duration(month.data.workedMinutes + month.data.creditedMinutes) : ''}
              target={month.data ? t('ofTarget', { target: duration(month.data.targetMinutes) }) : undefined}
              meter={
                month.data
                  ? progressRatio(
                      month.data.workedMinutes + month.data.creditedMinutes,
                      month.data.targetMinutes,
                    )
                  : undefined
              }
              caption={
                month.data
                  ? t('workingDays', { worked: month.data.workedDays, total: month.data.workingDays })
                  : undefined
              }
            />
            <Figure
              label={t('overtime')}
              loading={week.isPending || month.isPending}
              value={week.data ? signed(week.data.overtimeMinutes) : ''}
              caption={
                week.data && month.data
                  ? t('overtimeCaption', { month: signed(month.data.overtimeMinutes) })
                  : undefined
              }
            />
          </>
        ) : null}
        {leave ? (
          <Figure
            label={t('leaveLeft')}
            loading={balance.isPending}
            value={balance.data ? String(balance.data.remainingDays) : '—'}
            target={balance.data ? t('ofDays', { total: balance.data.totalDays }) : undefined}
            caption={
              balance.data
                ? t('leaveCaption', {
                    used: balance.data.usedDays,
                    planned: balance.data.approvedUpcomingDays,
                    pending: balance.data.pendingDays,
                  })
                : balance.isSuccess
                  ? t('noBalance')
                  : undefined
            }
          />
        ) : null}
      </dl>
    </Card>
  );
}

function Figure({
  label,
  value,
  target,
  caption,
  meter,
  loading,
}: {
  label: string;
  value: string;
  target?: string;
  caption?: string;
  meter?: number;
  loading: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-6 p-16 tablet:p-20">
      <dt className="truncate fga-label text-admin-text-tertiary">{label}</dt>
      {loading ? (
        <dd className="flex flex-col gap-8">
          <Skeleton className="h-28 w-1/2" />
          <Skeleton className="h-12 w-3/4" />
        </dd>
      ) : (
        <dd className="flex min-w-0 flex-col gap-6">
          <p className="flex flex-wrap items-baseline gap-x-6">
            <span className="fga-display-kpi text-text-primary tabular-nums">{value}</span>
            {target ? (
              <span className="fga-body-default text-admin-text-tertiary tabular-nums">{target}</span>
            ) : null}
          </p>
          {meter !== undefined ? <Meter ratio={meter} label={`${label}: ${value} ${target ?? ''}`} /> : null}
          {caption ? <span className="fga-caption text-admin-text-tertiary">{caption}</span> : null}
        </dd>
      )}
    </div>
  );
}

function WeekCard({ employee }: { employee: Employee }) {
  const t = useTranslations('employees.overview');
  const today = todayIn(employee.timeZone);
  const week = useEmployeeWeek(employee.id, today);
  return (
    <Card
      title={week.data ? t('week', { week: week.data.isoWeek }) : t('thisWeek')}
      actions={
        <Button asChild variant="ghost" size="small">
          <Link href={recordRoutes.employeeHours(employee.id, week.data?.startDate ?? today)}>
            {t('openTimesheet')}
            <ArrowRight strokeWidth={1.75} />
          </Link>
        </Button>
      }
    >
      {week.isPending ? (
        <div className="grid grid-cols-2 gap-8 tablet:grid-cols-4 desktop:grid-cols-7">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-96" />
          ))}
        </div>
      ) : week.isError ? (
        <ErrorState error={week.error} title={t('weekFailed')} onRetry={() => void week.refetch()} />
      ) : (
        <WeekStrip
          label={t('week', { week: week.data.isoWeek })}
          days={week.data.days}
          timeZone={employee.timeZone}
          hrefFor={(date) => recordRoutes.employeeHours(employee.id, date)}
        />
      )}
    </Card>
  );
}

function PendingRequests({
  employee,
  corrections,
  leave,
}: {
  employee: Employee;
  corrections: boolean;
  leave: boolean;
}) {
  const t = useTranslations('employees.overview');
  const tReasons = useTranslations('employees.corrections.reasons');
  const tLeave = useTranslations('hours.day.leave');
  const day = useDayFormat();
  const pendingCorrections = usePendingCorrections(employee.id, corrections);
  const pendingLeave = usePendingLeaveRequests(employee.id, leave);
  const loading = (corrections && pendingCorrections.isPending) || (leave && pendingLeave.isPending);
  const failed = [pendingCorrections, pendingLeave].find((query) => query.isError);
  const total = (pendingCorrections.data?.totalItems ?? 0) + (pendingLeave.data?.totalItems ?? 0);

  return (
    <Card
      title={t('pendingTitle')}
      actions={
        total > 0 ? (
          <span className="fga-label text-status-warning-text tabular-nums">
            {t('open', { count: total })}
          </span>
        ) : null
      }
      flush
    >
      {loading ? (
        <div className="flex flex-col gap-12 p-16">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : failed ? (
        <ErrorState error={failed.error} title={t('pendingFailed')} onRetry={() => void failed.refetch()} />
      ) : total === 0 ? (
        <p className="px-16 py-20 fga-body-default text-admin-text-tertiary">{t('noPending')}</p>
      ) : (
        <ul className="divide-y divide-admin-border-default">
          {(pendingCorrections.data?.items ?? []).map((correction) => (
            <RequestRow
              key={correction.id}
              icon={<History strokeWidth={1.75} />}
              title={t('correctionTitle', { date: day.short(correction.date) })}
              detail={tReasons(correction.reasonCode)}
              href={recordRoutes.timeCorrection(correction.id)}
            />
          ))}
          {(pendingLeave.data?.items ?? []).map((request) => (
            <RequestRow
              key={request.id}
              icon={<CalendarDays strokeWidth={1.75} />}
              title={t('leaveTitle', {
                type: tLeave(request.type),
                range:
                  request.startDate === request.endDate
                    ? day.short(request.startDate)
                    : day.range(request.startDate, request.endDate),
              })}
              detail={t('leaveDetail', { days: request.workingDays })}
              href={recordRoutes.leaveRequest(request.id)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function RequestRow({
  icon,
  title,
  detail,
  href,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  href: Route;
}) {
  const t = useTranslations('employees.overview');
  return (
    <li className="flex flex-wrap items-center gap-x-12 gap-y-8 px-16 py-12">
      <span aria-hidden className="flex text-admin-text-tertiary [&_svg]:size-16">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="fga-body-strong text-text-primary">{title}</p>
        <p className="fga-caption text-admin-text-tertiary">{detail}</p>
      </div>
      <StatusBadge status="PENDING" />
      <Button asChild size="small">
        <Link href={href}>{t('review')}</Link>
      </Button>
    </li>
  );
}

function DetailsCard({ employee }: { employee: Employee }) {
  const t = useTranslations('employees.details');
  const tRegions = useTranslations('settings.leave.regions');
  const tEdit = useTranslations('employees.profile');
  const can = useCan();
  const openEdit = useOpenEdit();
  const day = useDayFormat();
  const { duration } = useDurationFormat();
  const teams = useTeamOptions(Boolean(employee.team));
  const supervisors = teams.data
    ?.find((team) => team.id === employee.team?.id)
    ?.supervisors.filter((s) => s.id !== employee.id);
  const regions = tRegions as unknown as { (key: string): string; has: (key: string) => boolean };
  const none = <span className="text-admin-text-tertiary">{t('none')}</span>;

  return (
    <Card
      title={t('title')}
      actions={
        can('employees.manage') ? (
          <IconButton label={tEdit('edit')} icon={<Pencil strokeWidth={1.75} />} onClick={openEdit} />
        ) : null
      }
    >
      <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-16 gap-y-12 fga-body-default">
        <Row label={t('employeeNumber')}>
          <span className="tabular-nums">{employee.employeeNumber}</span>
        </Row>
        <Row label={t('email')}>
          {employee.email ? (
            <a href={`mailto:${employee.email}`} className="break-all text-text-accent hover:underline">
              {employee.email}
            </a>
          ) : (
            none
          )}
        </Row>
        <Row label={t('phone')}>{employee.phone ?? none}</Row>
        <Row label={t('team')}>
          {employee.team ? (
            <Link href={recordRoutes.team(employee.team.id)} className="text-text-accent hover:underline">
              {employee.team.name}
            </Link>
          ) : (
            none
          )}
        </Row>
        <Row label={t('supervisor')}>
          {supervisors && supervisors.length > 0 ? supervisors.map((s) => s.displayName).join(', ') : none}
        </Row>
        {employee.supervisedTeams.length > 0 ? (
          <Row label={t('supervises')}>
            <span className="flex flex-wrap gap-x-8">
              {employee.supervisedTeams.map((team) => (
                <Link
                  key={team.id}
                  href={recordRoutes.team(team.id)}
                  className="text-text-accent hover:underline"
                >
                  {team.name}
                </Link>
              ))}
            </span>
          </Row>
        ) : null}
        <Row label={t('startDate')}>{employee.hiredOn ? day.medium(employee.hiredOn) : none}</Row>
        {employee.leftOn ? <Row label={t('lastDay')}>{day.medium(employee.leftOn)}</Row> : null}
        <Row label={t('schedule')}>
          {t('scheduleValue', {
            name: employee.workSchedule.name,
            hours: duration(employee.workSchedule.weeklyMinutes),
          })}
        </Row>
        <Row label={t('timeZone')}>{employee.timeZone}</Row>
        <Row label={t('holidayRegion')}>
          {regions.has(employee.holidayRegion) ? regions(employee.holidayRegion) : employee.holidayRegion}
        </Row>
      </dl>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-admin-text-tertiary">{label}</dt>
      <dd className="min-w-0 text-text-primary">{children}</dd>
    </>
  );
}
