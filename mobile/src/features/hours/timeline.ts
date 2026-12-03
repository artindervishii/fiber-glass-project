import type { TFunction } from 'i18next';

import { formatDuration, formatTime } from '@/i18n/format';

import { OPEN_TIME } from './presentation';
import type { LocationInfo, TimesheetDay } from './types';

export type TimelineMarker = 'clock' | 'break' | 'missing' | 'running';

export interface TimelineEntry {
  key: string;
  marker: TimelineMarker;
  /** "06:58", or the open-time placeholder. */
  time: string;
  title: string;
  caption?: string;
  tone: 'default' | 'danger';
}

const MINUTE_MS = 60_000;

/** Where the employee was at start/stop, as text: the address, or why there is none. Never coordinates. */
export function locationText(location: LocationInfo | undefined, t: TFunction<'hours'>): string | undefined {
  if (!location) return undefined;
  if (location.status === 'CAPTURED') return location.address ?? t('location.saved');
  return location.status === 'PERMISSION_DENIED' ? t('location.permissionDenied') : t('location.unavailable');
}

export interface TimelineOptions {
  t: TFunction<'hours'>;
  timeZone?: string;
  /** End time asked for in a rejected correction ("Requested 16:20 · not approved"). */
  rejectedEndAt?: string;
}

/**
 * Clock-in, breaks and clock-out of every session of the day, in order, from the server's sessions.
 * Break lengths are the span between the two saved timestamps; day totals always come from the server.
 */
export function timelineEntries(
  day: TimesheetDay,
  { t, timeZone, rejectedEndAt }: TimelineOptions,
): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const today = day.kind === 'TODAY';
  for (const session of day.sessions) {
    entries.push({
      key: `${session.id}-start`,
      marker: 'clock',
      time: formatTime(session.startedAt, timeZone),
      title: t('timeline.clockIn'),
      caption: locationText(session.startLocation, t),
      tone: 'default',
    });
    session.breaks.forEach((period, index) => {
      const start = formatTime(period.startedAt, timeZone);
      if (!period.endedAt) {
        entries.push({
          key: `${session.id}-break-${index}`,
          marker: 'break',
          time: start,
          title: t('timeline.breakRunning'),
          caption: t('timeline.since', { time: start }),
          tone: 'default',
        });
        return;
      }
      // Whole minutes, rounded down like the server's break totals, so the rows add up to the total.
      const minutes = Math.floor((Date.parse(period.endedAt) - Date.parse(period.startedAt)) / MINUTE_MS);
      entries.push({
        key: `${session.id}-break-${index}`,
        marker: 'break',
        time: start,
        title: t('timeline.break', { value: formatDuration(minutes) }),
        caption: `${start} – ${formatTime(period.endedAt, timeZone)}`,
        tone: 'default',
      });
    });
    const missing = session.flags.includes('MISSING_CLOCK_OUT') || (!session.endedAt && !today);
    if (session.endedAt && !missing) {
      const corrected = session.flags.includes('CORRECTED');
      const place = locationText(session.stopLocation, t);
      entries.push({
        key: `${session.id}-end`,
        marker: 'clock',
        time: formatTime(session.endedAt, timeZone),
        title: t('timeline.clockOut'),
        caption: corrected ? [place, t('timeline.corrected')].filter(Boolean).join(' · ') : place,
        tone: 'default',
      });
    } else if (missing) {
      entries.push({
        key: `${session.id}-end`,
        marker: 'missing',
        time: OPEN_TIME,
        title: t('timeline.clockOutMissing'),
        caption: rejectedEndAt
          ? t('timeline.requestedNotApproved', { time: formatTime(rejectedEndAt, timeZone) })
          : t('timeline.clockOutMissingCaption'),
        tone: 'danger',
      });
    } else {
      entries.push({
        key: `${session.id}-end`,
        marker: 'running',
        time: OPEN_TIME,
        title: t('timeline.working'),
        tone: 'default',
      });
    }
  }
  return entries;
}
