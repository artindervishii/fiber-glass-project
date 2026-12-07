'use client';

import { Info, MapPinOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { Select } from '@/components/form/Select';
import { MAP_TILES_CONFIGURED, type MapPoint, PointMap } from '@/components/map/PointMap';
import { cn } from '@/lib/cn';
import { useTeamOptions } from '../teams/api';
import { useClockTime, useDayFormat } from '../working-hours/format';
import { type MapEntry, type MapPointData, useAttendanceMap } from './api';
import { LocationInfo } from './LocationInfo';

const ALL = '__all';

interface RecordedPoint {
  id: string;
  entry: MapEntry;
  point: MapPointData;
  which: 'start' | 'stop';
  located: boolean;
}

/**
 * The map (06): every clock-in and clock-out of the day as a single dot at the position the app recorded, and the
 * job sites. Nothing between the points is tracked or drawn. The list beside it holds the same points, so every
 * one can also be reached without the map.
 */
export function AttendanceMapView({
  date,
  teamId,
  onTeamChange,
}: {
  date: string;
  teamId: string | undefined;
  onTeamChange: (teamId: string | undefined) => void;
}) {
  const t = useTranslations('attendance.map');
  const tLegend = useTranslations('attendance.map.legend');
  const day = useDayFormat();
  const clock = useClockTime();
  const teams = useTeamOptions();
  const [jobSiteId, setJobSiteId] = useState<string>();
  const query = useAttendanceMap(date, teamId, jobSiteId);
  const [selected, setSelected] = useState<string>();

  const recorded = useMemo<RecordedPoint[]>(() => {
    const list: RecordedPoint[] = [];
    for (const entry of query.data?.items ?? []) {
      list.push({
        id: `${entry.sessionId}-start`,
        entry,
        point: entry.start,
        which: 'start',
        located: hasPosition(entry.start),
      });
      if (entry.stop) {
        list.push({
          id: `${entry.sessionId}-stop`,
          entry,
          point: entry.stop,
          which: 'stop',
          located: hasPosition(entry.stop),
        });
      }
    }
    return list.toSorted((a, b) => a.point.at.localeCompare(b.point.at));
  }, [query.data]);

  const points = useMemo<MapPoint[]>(
    () =>
      recorded
        .filter((r) => r.located)
        .map((r) => ({
          id: r.id,
          latitude: r.point.latitude!,
          longitude: r.point.longitude!,
          kind:
            r.point.eventStatus === 'NEEDS_REVIEW' || r.point.eventStatus === 'REJECTED' ? 'review' : r.which,
          label: `${r.entry.employee.displayName} · ${r.which === 'start' ? t('clockIn') : t('clockOut')} ${clock(r.point.at)}`,
        })),
    [recorded, clock, t],
  );
  const sites = useMemo(
    () =>
      (query.data?.jobSites ?? [])
        .filter((site) => site.latitude !== undefined && site.longitude !== undefined)
        .map((site) => ({
          id: site.id,
          latitude: site.latitude!,
          longitude: site.longitude!,
          name: site.name,
        })),
    [query.data],
  );
  const siteOptions = query.data?.jobSites ?? [];

  return (
    <div className="grid items-start gap-card-gap desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)]">
      <Card
        flush
        title={day.long(date)}
        description={
          query.data ? t('summary', { sites: siteOptions.length, points: recorded.length }) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-8">
            <Select
              aria-label={t('team')}
              value={teamId ?? ALL}
              onValueChange={(value) => onTeamChange(value === ALL ? undefined : value)}
              options={[
                { value: ALL, label: t('allTeams') },
                ...(teams.data ?? []).map((team) => ({ value: team.id, label: team.name })),
              ]}
              size="filter"
            />
            <Select
              aria-label={t('jobSite')}
              value={jobSiteId ?? ALL}
              onValueChange={(value) => setJobSiteId(value === ALL ? undefined : value)}
              options={[
                { value: ALL, label: t('allJobSites') },
                ...siteOptions.map((site) => ({
                  value: site.id,
                  label: `${site.name} · ${site.project.name}`,
                })),
              ]}
              size="filter"
            />
          </div>
        }
      >
        {!MAP_TILES_CONFIGURED ? (
          <div className="border-b border-admin-border-default p-16">
            <Banner tone="info" title={t('noTilesTitle')}>
              {t('noTilesBody')}
            </Banner>
          </div>
        ) : null}
        {query.isError ? (
          <ErrorState error={query.error} title={t('failed')} onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <Skeleton className="h-(--container-dialog) rounded-none" />
        ) : (
          <PointMap
            label={t('mapLabel', { date: day.long(date) })}
            points={points}
            sites={sites}
            selectedId={selected}
            onSelect={setSelected}
            className="h-(--container-dialog) tablet:h-(--container-dialog-wide)"
          >
            {/* Inside the map, so the legend stays with it in full screen. */}
            <ul
              aria-label={t('legendLabel')}
              className="absolute bottom-12 left-12 z-10 flex flex-wrap gap-x-12 gap-y-4 rounded-control border border-admin-border-default bg-surface-raised px-8 py-4 shadow-overlay"
            >
              <Legend className="bg-status-success" label={tLegend('clockIn')} />
              <Legend className="bg-brand-navy" label={tLegend('clockOut')} />
              <Legend className="bg-status-danger" label={tLegend('review')} />
            </ul>
          </PointMap>
        )}
      </Card>
      <Card
        title={t('listTitle')}
        actions={
          query.data ? (
            <span className="fga-caption text-admin-text-tertiary tabular-nums">
              {t('count', { count: recorded.length })}
            </span>
          ) : undefined
        }
        flush
      >
        {query.isPending ? (
          <div className="flex flex-col gap-8 p-16">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        ) : recorded.length === 0 ? (
          <EmptyState icon={<MapPinOff strokeWidth={1.75} />} title={t('emptyTitle')}>
            {t('emptyBody')}
          </EmptyState>
        ) : (
          <ul className="max-h-(--container-dialog-wide) divide-y divide-admin-border-default overflow-y-auto">
            {recorded.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={selected === r.id}
                  disabled={!r.located}
                  onClick={() => setSelected(r.id)}
                  className={cn(
                    'grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-12 gap-y-4 px-16 py-8 text-left outline-none',
                    'hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring disabled:cursor-default disabled:hover:bg-transparent',
                    selected === r.id && 'bg-status-neutral-subtle',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-8">
                    <span
                      aria-hidden
                      className={cn(
                        'size-8 shrink-0 rounded-full',
                        r.point.eventStatus === 'NEEDS_REVIEW' || r.point.eventStatus === 'REJECTED'
                          ? 'bg-status-danger'
                          : r.which === 'start'
                            ? 'bg-status-success'
                            : 'bg-brand-navy dark:bg-text-primary',
                      )}
                    />
                    <span className="truncate fga-body-strong text-text-primary">
                      {r.entry.employee.displayName} · {r.which === 'start' ? t('clockIn') : t('clockOut')}
                    </span>
                  </span>
                  <span className="fga-body-default text-text-primary tabular-nums">{clock(r.point.at)}</span>
                  <LocationInfo
                    className="col-span-2"
                    location={{
                      status: r.point.locationStatus,
                      address: r.point.address,
                      accuracyMeters: r.point.accuracyMeters,
                    }}
                    eventStatus={r.point.eventStatus}
                    syncedLate={r.point.syncedLate}
                  />
                  {r.entry.state === 'MISSING_CLOCK_OUT' && r.which === 'start' ? (
                    <StatusMark tone="danger" className="col-span-2">
                      {t('missingClockOut')}
                    </StatusMark>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-admin-border-default p-16">
          <p className="flex items-start gap-8 fga-caption text-admin-text-tertiary">
            <Info aria-hidden className="mt-2 size-12 shrink-0" strokeWidth={2} />
            {t('note')}
          </p>
        </div>
      </Card>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <li className="flex items-center gap-6 fga-caption text-text-primary">
      <span aria-hidden className={cn('size-8 rounded-full', className)} />
      {label}
    </li>
  );
}

function hasPosition(point: MapPointData): boolean {
  return point.locationStatus === 'CAPTURED' && point.latitude !== undefined && point.longitude !== undefined;
}
