'use client';

import { CloudOff, LockKeyhole, MapPin, MapPinOff } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { cn } from '@/lib/cn';
import type { AttendanceEventStatus, EventLocation } from './api';

/**
 * Where a clock-in or clock-out was recorded, exactly as the backend returned it: the address and accuracy, or
 * why there is no position. Coordinates are never shown as text. Flags the backend sets (needs review, synced
 * late, rejected) appear as marks beside it.
 */
export function LocationInfo({
  location,
  eventStatus,
  syncedLate = false,
  className,
}: {
  location: Pick<EventLocation, 'status' | 'address' | 'accuracyMeters'> | undefined;
  eventStatus?: AttendanceEventStatus;
  syncedLate?: boolean;
  className?: string;
}) {
  const t = useTranslations('attendance.location');
  const format = useFormatter();
  const accuracy =
    location?.accuracyMeters !== undefined
      ? t('accuracy', { meters: format.number(location.accuracyMeters, { maximumFractionDigits: 0 }) })
      : undefined;

  let icon = <MapPin strokeWidth={1.75} />;
  let primary: string;
  let secondary: string | undefined;
  let tone = 'text-admin-text-tertiary';
  if (!location) {
    icon = <MapPinOff strokeWidth={1.75} />;
    primary = t('none');
  } else if (location.status === 'CAPTURED') {
    primary = location.address ?? t('captured');
    secondary = accuracy;
    tone = 'text-status-success-text';
  } else if (location.status === 'PERMISSION_DENIED') {
    icon = <LockKeyhole strokeWidth={1.75} />;
    primary = t('denied');
    secondary = t('deniedHint');
    tone = 'text-status-danger-text';
  } else {
    icon = <MapPinOff strokeWidth={1.75} />;
    primary = t('unavailable');
    secondary = t('unavailableHint');
    tone = 'text-status-warning-text';
  }

  return (
    <div className={cn('flex min-w-0 items-start gap-8', className)}>
      <span aria-hidden className={cn('flex h-20 shrink-0 items-center [&_svg]:size-16', tone)}>
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <span title={primary} className="line-clamp-2 fga-body-default break-words text-text-primary">
          {primary}
        </span>
        {secondary ? (
          <span className="fga-caption break-words text-admin-text-tertiary">{secondary}</span>
        ) : null}
        {eventStatus === 'NEEDS_REVIEW' || eventStatus === 'REJECTED' || syncedLate ? (
          <span className="flex flex-wrap gap-x-8 gap-y-2">
            {eventStatus === 'NEEDS_REVIEW' ? (
              <StatusMark tone="danger">{t('needsReview')}</StatusMark>
            ) : null}
            {eventStatus === 'REJECTED' ? <StatusMark tone="danger">{t('rejected')}</StatusMark> : null}
            {syncedLate ? (
              <StatusMark tone="neutral" icon={CloudOff}>
                {t('syncedLate')}
              </StatusMark>
            ) : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}
