'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTimeZone, useTranslations } from 'next-intl';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { addDaysIso, todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PersonCell } from '@/components/table/cells';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { useDayFormat } from '../working-hours/format';
import { useUpcomingLeave } from './api';

/** Days ahead the "Leave coming up" card looks. */
export const UPCOMING_LEAVE_DAYS = 14;

/**
 * Approved and pending leave in the next two weeks, for all teams the account sees or one team. `compact` keeps
 * the two-line rows for a narrow side column.
 */
export function UpcomingLeave({ teamId, compact = false }: { teamId?: string; compact?: boolean }) {
  const t = useTranslations('teams.leave');
  const tType = useTranslations('hours.day.leave');
  const timeZone = useTimeZone() ?? 'Europe/Berlin';
  const day = useDayFormat();
  const today = todayIn(timeZone);
  const leave = useUpcomingLeave(today, addDaysIso(today, UPCOMING_LEAVE_DAYS), teamId);
  const items = (leave.data?.items ?? []).filter((r) => r.status === 'APPROVED' || r.status === 'PENDING');

  return (
    <Card
      title={t('title')}
      description={t('description', { days: UPCOMING_LEAVE_DAYS })}
      actions={
        <Button asChild variant="ghost" size="small">
          <Link href="/leave-calendar">
            {t('calendar')}
            <ArrowRight strokeWidth={1.75} />
          </Link>
        </Button>
      }
      flush
    >
      {leave.isPending ? (
        <div className="flex flex-col gap-8 p-16">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : leave.isError ? (
        <ErrorState error={leave.error} title={t('failed')} onRetry={() => void leave.refetch()} />
      ) : items.length === 0 ? (
        <p className="px-16 py-20 fga-body-default text-admin-text-tertiary">{t('none')}</p>
      ) : (
        <ul className="divide-y divide-admin-border-default">
          {items.map((request) => (
            <li key={request.id}>
              <Link
                href={recordRoutes.leaveRequest(request.id)}
                className={cn(
                  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-16 gap-y-4 px-16 py-8 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring',
                  !compact && 'tablet:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]',
                )}
              >
                <PersonCell name={request.employee.displayName} secondary={tType(request.type)} />
                <span
                  className={cn(
                    'fga-body-default whitespace-nowrap text-text-primary',
                    compact ? 'order-last col-span-2' : 'max-tablet:order-last',
                  )}
                >
                  {request.startDate === request.endDate
                    ? day.short(request.startDate)
                    : day.range(request.startDate, request.endDate)}
                  {compact ? (
                    <span className="text-admin-text-tertiary">
                      {' · '}
                      {t('days', { count: request.workingDays })}
                    </span>
                  ) : null}
                </span>
                {compact ? null : (
                  <span className="fga-caption text-admin-text-tertiary max-tablet:hidden">
                    {t('days', { count: request.workingDays })}
                  </span>
                )}
                <StatusBadge status={request.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
