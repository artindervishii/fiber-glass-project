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
 * Approved and pending leave in the next two weeks, for all teams the account sees or one team. `compact` is for
 * the narrow side column from 1280 px: there, as on phones, the dates go on a second line under the name.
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
                  'tablet:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]',
                  compact && 'desktop:grid-cols-[minmax(0,1fr)_auto]',
                )}
              >
                <PersonCell name={request.employee.displayName} secondary={tType(request.type)} />
                {/* On its own line the dates start under the name: avatar plus the gap after it. */}
                <span
                  className={cn(
                    'fga-body-default whitespace-nowrap text-text-primary',
                    'max-tablet:order-last max-tablet:col-span-2 max-tablet:pl-[calc(var(--spacing-28)+var(--spacing-8))]',
                    compact &&
                      'desktop:order-last desktop:col-span-2 desktop:pl-[calc(var(--spacing-28)+var(--spacing-8))]',
                  )}
                >
                  {request.startDate === request.endDate
                    ? day.short(request.startDate)
                    : day.range(request.startDate, request.endDate)}
                  <span className={cn('text-admin-text-tertiary tablet:hidden', compact && 'desktop:inline')}>
                    {' · '}
                    {t('days', { count: request.workingDays })}
                  </span>
                </span>
                <span
                  className={cn(
                    'fga-caption text-admin-text-tertiary max-tablet:hidden',
                    compact && 'desktop:hidden',
                  )}
                >
                  {t('days', { count: request.workingDays })}
                </span>
                <StatusBadge status={request.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
