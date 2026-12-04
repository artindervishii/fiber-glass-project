'use client';

import { Bot } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { PersonCell } from '@/components/table/cells';
import { useCan } from '@/lib/auth/AccessProvider';
import { useClockTime, useDayFormat } from '../working-hours/format';
import { type AttendanceEvent, isSystemStop, useAttendanceEvents } from './api';
import { LocationInfo } from './LocationInfo';
import { localDateOf } from './time';

const COLLAPSED = 5;
const PAGE_SIZE = 20;

/**
 * Events waiting for review (no position, a large clock difference, a stop the system added at midnight), newest
 * first. Each opens the session drawer on its day, where it is resolved. Hidden when nothing waits.
 */
export function ReviewQueue({ onOpen }: { onOpen: (event: AttendanceEvent) => void }) {
  const t = useTranslations('attendance.review');
  const tType = useTranslations('attendance.eventType');
  const clock = useClockTime();
  const day = useDayFormat();
  const can = useCan();
  const resolve = can('attendance.resolve', 'TEAM');
  const [expanded, setExpanded] = useState(false);
  const events = useAttendanceEvents({ status: 'NEEDS_REVIEW', page: 0, size: PAGE_SIZE });

  if (events.isPending) {
    return (
      <Card title={t('title')}>
        <div className="flex flex-col gap-8">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </Card>
    );
  }
  if (events.isError) {
    return (
      <Card title={t('title')}>
        <ErrorState error={events.error} title={t('failed')} onRetry={() => void events.refetch()} />
      </Card>
    );
  }
  const items = events.data.items;
  if (items.length === 0) return null;
  const visible = expanded ? items : items.slice(0, COLLAPSED);
  const total = events.data.totalItems;

  return (
    <Card
      title={t('title')}
      description={resolve ? t('descriptionResolve') : t('description')}
      actions={
        <span className="fga-caption text-admin-text-tertiary tabular-nums">
          {t('count', { count: total })}
        </span>
      }
      flush
    >
      <ul className="divide-y divide-admin-border-default">
        {visible.map((event) => {
          const system = isSystemStop(event);
          return (
            <li
              key={event.id}
              className="grid items-center gap-x-16 gap-y-8 px-16 py-8 tablet:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,3fr)_auto]"
            >
              <PersonCell name={event.employee.displayName} secondary={event.employee.employeeNumber} />
              <div className="flex min-w-0 flex-col gap-2">
                <span className="fga-body-strong text-text-primary">{tType(event.type)}</span>
                <span className="fga-caption text-admin-text-tertiary tabular-nums">
                  {day.short(localDateOf(event.occurredAt, event.timeZone))} ·{' '}
                  {clock(event.occurredAt, event.timeZone)}
                </span>
              </div>
              {system ? (
                <span className="flex items-center gap-8 fga-body-default text-text-primary">
                  <Bot aria-hidden className="size-16 shrink-0 text-status-danger-text" strokeWidth={1.75} />
                  {t('systemStop')}
                </span>
              ) : event.type === 'WORK_START' || event.type === 'WORK_STOP' ? (
                <LocationInfo location={event.location} />
              ) : (
                <span className="fga-body-default text-admin-text-tertiary">{t('noLocationForType')}</span>
              )}
              <Button
                size="small"
                onClick={() => onOpen(event)}
                className="justify-self-start tablet:justify-self-end"
              >
                {resolve ? t('review') : t('open')}
              </Button>
            </li>
          );
        })}
      </ul>
      {items.length > COLLAPSED ? (
        <div className="border-t border-admin-border-default px-16 py-8">
          <Button variant="ghost" size="small" onClick={() => setExpanded((value) => !value)}>
            {expanded ? t('showFewer') : t('showAll', { count: items.length })}
          </Button>
          {total > items.length && expanded ? (
            <span className="ml-8 fga-caption text-admin-text-tertiary">
              {t('more', { count: total - items.length })}
            </span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
