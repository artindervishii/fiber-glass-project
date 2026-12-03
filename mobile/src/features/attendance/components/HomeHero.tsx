import {
  Check,
  Circle,
  Clock,
  CloudCheck,
  Coffee,
  LocateFixed,
  MapPin,
  Pause,
  RefreshCw,
  Smartphone,
  TriangleAlert,
  createLucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { HeroCard, StatusChip, type HeroFooter } from '@/components';
import { formatDuration, formatTime, formatTimer } from '@/i18n/format';

import { daySummary, type JobSiteRef } from '../derive';
import type { AttendanceModel } from '../useAttendanceModel';

/** The small green "live" dot of the Working chip (drawn as a dot, not a play glyph). */
const LiveDot = createLucideIcon('LiveDot', [['circle', { cx: '12', cy: '12', r: '5', key: 'dot' }]]);

export interface HomeHeroProps {
  model: AttendanceModel;
  /** "Getting your location…" after Start Work. */
  starting: boolean;
  jobSite: JobSiteRef | null;
  /** The chosen site came from the phone's copy (offline). */
  jobSiteFromCache: boolean;
  onChangeJobSite: () => void;
  onOpenSync: () => void;
}

function pausedCaption(
  t: ReturnType<typeof useTranslation<'attendance'>>['t'],
  minBreakSeconds?: number,
): string | undefined {
  if (!minBreakSeconds) return undefined;
  if (minBreakSeconds % 60 === 0) return t('hero.pausedCaption', { count: minBreakSeconds / 60 });
  return t('hero.pausedCaptionSeconds', { count: minBreakSeconds });
}

/** The hero card for every Home state (handoff 4 "Home is a state machine"). */
export function HomeHero({
  model,
  starting,
  jobSite,
  jobSiteFromCache,
  onChangeJobSite,
  onOpenSync,
}: HomeHeroProps) {
  const { t } = useTranslation('attendance');
  const { derived, totals, flags, phase, sync, timeZone } = model;
  const session = derived.session;
  const time = (ms: number) => formatTime(ms, timeZone);
  // Every state sets the hero's label: Android keeps a previous state's label when a later one has none.
  const workedTodayLabel = t('a11y.timer', {
    label: t('hero.workedToday'),
    value: `${formatDuration(totals.workedTodaySec / 60)} ${t('hero.hours')}`,
  });

  const syncFooter = (): HeroFooter | null => {
    if (sync === 'onDevice') {
      return {
        icon: Smartphone,
        title: t('hero.savedOnDevice'),
        caption: t('hero.savedOnDeviceCaption'),
        onPress: onOpenSync,
      };
    }
    if (sync === 'waiting') {
      return {
        icon: RefreshCw,
        title: t('hero.waitingToSync'),
        caption: t('hero.waitingToSyncCaption'),
        onPress: onOpenSync,
      };
    }
    if (sync === 'failed') {
      return {
        icon: TriangleAlert,
        title: t('hero.syncFailed'),
        caption: t('hero.syncFailedCaption'),
        onPress: onOpenSync,
      };
    }
    return null;
  };

  const siteFooter = (caption: string | undefined, withChange: boolean): HeroFooter => {
    if (!jobSite) {
      return {
        icon: MapPin,
        title: t('hero.noJobSite'),
        caption: t('hero.noJobSiteCaption'),
        ...(withChange ? { onPress: onChangeJobSite } : {}),
      };
    }
    return {
      icon: MapPin,
      title: jobSite.name,
      ...(caption ? { caption } : {}),
      ...(withChange ? { actionLabel: t('hero.change'), onPress: onChangeJobSite } : {}),
    };
  };

  if (phase === 'onBreak' && session) {
    return (
      <HeroCard
        testID="home-hero"
        state="break"
        chips={<StatusChip tone="onWarning" icon={Coffee} label={t('chip.onBreak')} />}
        label={t('hero.breakTime')}
        value={formatTimer(totals.currentBreakSec)}
        subline={t('hero.breakSubline', {
          time: time(totals.currentBreakStartMs ?? session.startMs),
          duration: formatDuration(totals.workedTodaySec / 60),
        })}
        footer={{
          icon: Pause,
          title: t('hero.pausedTitle'),
          ...optional('caption', pausedCaption(t, derived.rules?.minBreakSeconds)),
        }}
        accessibilityLabel={t('a11y.timer', {
          label: t('hero.breakTime'),
          value: formatTimer(totals.currentBreakSec),
        })}
      />
    );
  }

  if (phase === 'working' && session) {
    // The timer is the day's total, so the start and break beside it are the day's too (as drawn,
    // they add up); in a second session the first start and the gap between sessions count.
    const day = daySummary(derived, totals);
    const startedAt = time(day?.startMs ?? session.startMs);
    const breakMin = (day?.breakSec ?? totals.breakTodaySec) / 60;
    const onDevice = session.startPending && sync === 'onDevice';
    const subline =
      onDevice && session.startLocationStatus === 'CAPTURED'
        ? t('hero.workingSublineGps', { time: startedAt })
        : breakMin >= 1
          ? t('hero.workingSubline', { time: startedAt, duration: formatDuration(breakMin) })
          : t('hero.workingSublineNoBreak', { time: startedAt });
    const locationCaption =
      session.startLocationStatus && session.startLocationStatus !== 'CAPTURED'
        ? (derived.rules?.locationRequiredToStart ?? true)
          ? t('hero.startFlagged')
          : t('hero.startNoLocation')
        : t('hero.locationSavedAt', { time: time(session.startMs) });
    const site = session.jobSite?.name ? { id: session.jobSite.id, name: session.jobSite.name } : jobSite;
    const footer =
      syncFooter() ??
      (site
        ? { icon: MapPin, title: site.name, caption: locationCaption }
        : siteFooter(locationCaption, false));
    return (
      <HeroCard
        testID="home-hero"
        state="working"
        chips={
          <>
            <StatusChip
              tone="brand"
              icon={LiveDot}
              iconFilled
              iconColor="statusLiveDot"
              label={t('chip.working')}
            />
            {flags.flags.has('OVERTIME') ? (
              <StatusChip
                tone="brand"
                icon={Clock}
                iconColor="statusWarning"
                label={t('chip.overtime', { duration: formatDuration(flags.overtimeSec / 60) })}
              />
            ) : null}
            {sync === 'onDevice' ? (
              <StatusChip tone="brand" icon={Smartphone} label={t('chip.onDevice')} />
            ) : null}
          </>
        }
        label={t('hero.workingTime')}
        value={formatTimer(totals.workedTodaySec)}
        subline={subline}
        footer={footer}
        accessibilityLabel={t('a11y.timer', {
          label: t('hero.workingTime'),
          value: formatTimer(totals.workedTodaySec),
        })}
      />
    );
  }

  if (phase === 'dayCompleted' && derived.lastCompleted) {
    const last = derived.lastCompleted;
    const day = daySummary(derived, totals);
    const site = last.jobSite?.name;
    const footer: HeroFooter = syncFooter() ?? {
      icon: CloudCheck,
      title: t('hero.savedAndSynced'),
      caption: site
        ? t('hero.syncedCaption', { site, time: time(last.endMs) })
        : t('hero.syncedCaptionNoSite', { time: time(last.endMs) }),
    };
    return (
      <HeroCard
        testID="home-hero"
        state="completed"
        chips={<StatusChip tone="brand" icon={Check} iconColor="statusLiveDot" label={t('chip.completed')} />}
        label={t('hero.workedToday')}
        value={formatDuration(totals.workedTodaySec / 60)}
        unit={t('hero.hours')}
        accessibilityLabel={workedTodayLabel}
        subline={t('hero.completedSubline', {
          start: time(day?.startMs ?? last.startMs),
          end: time(last.endMs),
          duration: formatDuration((day?.breakSec ?? totals.breakTodaySec) / 60),
        })}
        footer={footer}
      />
    );
  }

  const fromCacheCaption =
    jobSiteFromCache && model.snapshotAtMs
      ? t('hero.siteFromLastSync', { time: formatTime(model.snapshotAtMs, timeZone) })
      : jobSite?.address;
  return (
    <HeroCard
      testID="home-hero"
      state={starting ? 'starting' : 'idle'}
      chips={
        starting ? (
          <StatusChip tone="brand" icon={LocateFixed} label={t('chip.starting')} />
        ) : (
          <StatusChip tone="brand" icon={Circle} label={t('chip.notWorking')} />
        )
      }
      label={t('hero.workedToday')}
      value={formatDuration(totals.workedTodaySec / 60)}
      unit={t('hero.hours')}
      accessibilityLabel={workedTodayLabel}
      footer={siteFooter(fromCacheCaption, !starting)}
    />
  );
}

function optional<K extends string>(key: K, value: string | undefined): { [P in K]?: string } {
  return (value ? { [key]: value } : {}) as { [P in K]?: string };
}
