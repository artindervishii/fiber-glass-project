import { router, useFocusEffect } from 'expo-router';
import { Bell, Coffee, Crosshair, Play, RefreshCw, Square, TriangleAlert } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { queryClient } from '@/api';
import {
  AppButton,
  ConfirmDialog,
  HomeHeader,
  Icon,
  InlineBanner,
  Screen,
  Text,
  WeekStrand,
  type LucideIcon,
} from '@/components';
import { useCurrentUser } from '@/features/auth';
import { BriefingHomeCard } from '@/features/briefings/BriefingHomeCard';
import { useTimesheetWeek } from '@/features/hours/api';
import { weekStartOf } from '@/features/hours/period';
import { notificationKeys, UrgentAnnouncementBanner, useUnreadCount } from '@/features/notifications';
import { useMyProfile } from '@/features/profile/api';
import { SiteReportHomeCard } from '@/features/site-reports/SiteReportHomeCard';
import { SplashReveal, SplashTarget } from '@/features/splash';
import {
  formatDuration,
  formatTime,
  formatWeekdayDate,
  formatWeekdayShortDate,
  parseLocalDate,
} from '@/i18n/format';
import { readUserJson, writeUserJson } from '@/offline/snapshot';
import { requestSync } from '@/offline/sync';
import { useTheme } from '@/theme';

import { attendanceKeys, useAttendanceStatusQuery, useMyJobSites, type AssignedJobSite } from './api';
import { HomeHero } from './components/HomeHero';
import { HomeHeroSkeleton, WeekStrandSkeleton } from './components/HomeSkeletons';
import { JobSitePickerSheet } from './components/JobSitePickerSheet';
import { GpsUnavailableSheet, LocationPermissionSheet } from './components/LocationSheets';
import { MissedClockOutCard } from './components/MissedClockOutCard';
import { StillWorkingSheet } from './components/StillWorkingSheet';
import { StopWorkSheet } from './components/StopWorkSheet';
import { WorkStartedSheet } from './components/WorkStartedSheet';
import type { JobSiteRef } from './derive';
import { useAttendanceModel, useHomeWeek } from './useAttendanceModel';
import { useWorkFlow, type FlowSheet } from './useWorkFlow';
import { useFooterFit } from './useFooterFit';

type StartedSheet = Extract<FlowSheet, { kind: 'started' }>;

const SELECTED_SITE_KEY = 'jobSite.selected';
const DISMISSED_ISSUES_KEY = 'missedClockOut.dismissed';
/** Handoff 3: on 360 × 640 the week card collapses to one line while working. */
const COMPACT_WEEK_MAX_HEIGHT = 700;

function hourInZone(ms: number, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(
    new Date(ms),
  );
  return Number(hour);
}

function hoursLabel(minutes: number): string {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : formatDuration(minutes);
}

/** The job site for the next start: the one picked on this phone, else the server's suggestion. */
function useJobSite(userId: string | null, sites: AssignedJobSite[], suggested?: JobSiteRef) {
  const [picked, setPicked] = useState<JobSiteRef | null>(() =>
    userId ? readUserJson<JobSiteRef>(userId, SELECTED_SITE_KEY) : null,
  );
  const pickedStillAssigned =
    picked !== null && (sites.length === 0 || sites.some((s) => s.id === picked.id));
  const fromList = sites.find((s) => s.assignedToday) ?? sites[0];
  let current: JobSiteRef | null = null;
  if (pickedStillAssigned) current = picked;
  else if (suggested) current = suggested;
  else if (fromList) {
    current = {
      id: fromList.id,
      name: fromList.name,
      ...(fromList.address ? { address: fromList.address } : {}),
    };
  }
  const pick = useCallback(
    (site: AssignedJobSite) => {
      const ref: JobSiteRef = {
        id: site.id,
        name: site.name,
        ...(site.address ? { address: site.address } : {}),
      };
      if (userId) writeUserJson(userId, SELECTED_SITE_KEY, ref);
      setPicked(ref);
    },
    [userId],
  );
  return { jobSite: current, pick };
}

/** Home: the time-tracking state machine of handoff 4, offline first. */
export function HomeScreen() {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  const { t: tc } = useTranslation('common');
  const user = useCurrentUser();
  const userId = user?.id ?? null;
  const profile = useMyProfile();
  const statusQuery = useAttendanceStatusQuery();
  const unread = useUnreadCount();
  const model = useAttendanceModel();
  const { sites, isLoading: sitesLoading } = useMyJobSites();
  const { jobSite, pick } = useJobSite(userId, sites, model.derived.suggestedJobSite);
  const flow = useWorkFlow({ userId, model, jobSite });
  const { height } = useWindowDimensions();
  // Footer blocks: two buttons while working or on a break; otherwise a button, plus the hint line
  // before the first start of the day and while locating.
  // A finished day keeps its quieter actions under the content (no footer), so nothing jumps while
  // "Start another session" locates.
  const dayDone = model.phase === 'dayCompleted';
  const fit = useFooterFit(2);
  const [dismissed, setDismissed] = useState<string[]>(() =>
    userId ? (readUserJson<string[]>(userId, DISMISSED_ISSUES_KEY) ?? []) : [],
  );
  const [refreshing, setRefreshing] = useState(false);

  const { derived, totals, flags, phase, timeZone, nowMs } = model;
  const firstName = profile.data?.firstName ?? user?.displayName.split(' ')[0] ?? '';
  const hour = hourInZone(nowMs, timeZone);
  const greeting =
    phase === 'onBreak'
      ? t('greeting.onBreak', { name: firstName })
      : hour < 12
        ? t('greeting.morning', { name: firstName })
        : hour < 18
          ? t('greeting.afternoon', { name: firstName })
          : t('greeting.evening', { name: firstName });

  const week = useHomeWeek(model, {
    today: t('week.today'),
    leave: t('week.leave'),
    open: t('week.open'),
    hours: (value) => t('week.a11yHours', { value }),
    day: (day, value) => t('week.a11yDay', { day, value }),
  });

  // While the first status of this app start loads and nothing saved describes today (just signed in, or the
  // saved status is from an earlier day): placeholders rather than a "Not working · 0:00" that may be wrong,
  // or a week card that appears a moment later. Offline the request waits (not fetching), so what is saved
  // shows at once; so does anything recorded on the phone today (the hero is then not "not working").
  const weekQuery = useTimesheetWeek(weekStartOf(parseLocalDate(derived.today)));
  const firstStatusLoading = !model.statusToday && statusQuery.isPending && statusQuery.isFetching;
  const heroLoading = firstStatusLoading && phase === 'notWorking' && !flow.starting;
  const weekLoading = !week && (firstStatusLoading || (weekQuery.isPending && weekQuery.isFetching));

  const issue = derived.openIssues.find(
    (i) => i.type === 'MISSING_CLOCK_OUT' && !dismissed.includes(i.sessionId),
  );
  const running = phase === 'working' || phase === 'onBreak';
  // Offline, the hero's "Saved on your device" replaces the offline banner where it is drawn
  // (offline-sync/session-saved-on-device, field/completed-offline). The break hero has no such footer.
  const heroShowsOnDevice = model.sync === 'onDevice' && (phase === 'working' || phase === 'dayCompleted');
  const rules = derived.rules;
  const supervisor = profile.data?.supervisor;

  const openCorrection = useCallback((date: string, sessionId: string) => {
    // The correction form for that day and session, with the reason preselected.
    router.push({ pathname: '/hours/correction', params: { date, reason: 'FORGOT_TO_STOP', sessionId } });
  }, []);

  const dismissIssue = useCallback(
    (sessionId: string) => {
      const next = [...dismissed, sessionId].slice(-20);
      setDismissed(next);
      if (userId) writeUserJson(userId, DISMISSED_ISSUES_KEY, next);
    },
    [dismissed, userId],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await requestSync('manual');
      await Promise.all([
        statusQuery.refetch(),
        unread.refetch(),
        queryClient.refetchQueries({ queryKey: notificationKeys.urgent, type: 'active' }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [statusQuery, unread]);

  // Back on Home (a tab switch, a screen closed on top): stale status, unread count and urgent banner load
  // again, so a decision, a corrected clock-out or an Urgent announcement shows up without pull to refresh
  // when no push arrives.
  useFocusEffect(
    useCallback(() => {
      void queryClient.refetchQueries({ queryKey: attendanceKeys.status, stale: true, type: 'active' });
      void queryClient.refetchQueries({
        queryKey: notificationKeys.unreadCount,
        stale: true,
        type: 'active',
      });
      void queryClient.refetchQueries({ queryKey: notificationKeys.urgent, stale: true, type: 'active' });
    }, []),
  );

  const stopSummary = useMemo(() => {
    const session = derived.session;
    return {
      // The session being stopped (one per day normally, so this is also the day).
      worked: formatDuration(totals.sessionWorkedSec / 60),
      range: session
        ? `${formatTime(session.startMs, timeZone)} – ${formatTime(totals.serverNowMs, timeZone)}`
        : '',
      breakTotal: formatDuration(totals.sessionBreakSec / 60),
      jobSiteName: session?.jobSite?.name,
    };
  }, [derived.session, totals, timeZone]);

  let footer: React.ReactNode;
  if (phase === 'working') {
    footer = (
      <>
        <AppButton
          label={t('actions.startBreak')}
          variant="break-hero"
          icon={Coffee}
          onPress={flow.startBreak}
          testID="home-start-break"
        />
        <AppButton
          label={t('actions.stopWork')}
          variant="destructive-tonal"
          icon={Square}
          iconFilled
          onPress={flow.openStop}
          testID="home-stop"
        />
      </>
    );
  } else if (phase === 'onBreak') {
    footer = (
      <>
        <AppButton
          label={t('actions.resumeWork')}
          variant="success-hero"
          icon={Play}
          iconFilled
          onPress={flow.resume}
          testID="home-resume"
        />
        <AppButton
          label={t('actions.stopWork')}
          variant="destructive-tonal"
          icon={Square}
          iconFilled
          onPress={flow.openStop}
          testID="home-stop"
        />
      </>
    );
  } else if (!dayDone) {
    const hint = flow.starting
      ? { text: t('hint.locating'), icon: null }
      : issue
        ? { text: t('hint.missedClockOut'), icon: null }
        : !model.online
          ? { text: t('hint.offline'), icon: Crosshair }
          : rules && !rules.locationRequiredToStart
            ? { text: t('hint.noLocationNeeded'), icon: Crosshair }
            : { text: t('hint.location'), icon: Crosshair };
    footer = (
      <>
        <AppButton
          label={t('actions.startWork')}
          variant="success-hero"
          icon={Play}
          iconFilled
          disabled={flow.starting}
          loading={flow.starting}
          loadingLabel={t('actions.locating')}
          onPress={flow.start}
          testID="home-start"
        />
        <Hint text={hint.text} icon={hint.icon} />
      </>
    );
  }

  const completedActions = dayDone ? (
    <View style={{ gap: theme.space[8] }} testID="home-completed-actions">
      <AppButton
        label={t('actions.startAnother')}
        variant="secondary"
        icon={Play}
        loading={flow.starting}
        loadingLabel={t('actions.locating')}
        onPress={flow.start}
        testID="home-start"
      />
      {flow.starting ? (
        <Hint text={t('hint.locating')} icon={null} />
      ) : (
        <AppButton
          label={t('completed.viewDetails')}
          variant="ghost"
          onPress={() => router.push({ pathname: '/hours/day/[date]', params: { date: derived.totalsDay } })}
          testID="home-view-day"
        />
      )}
    </View>
  ) : null;

  const sheet = flow.sheet;
  // The Work started sheet keeps its content while it slides out after closing.
  const [lastStarted, setLastStarted] = useState<StartedSheet | null>(null);
  if (sheet?.kind === 'started' && sheet !== lastStarted) setLastStarted(sheet);
  const started = sheet?.kind === 'started' ? sheet : lastStarted;
  return (
    <View style={styles.root} onLayout={fit.onRootLayout} testID="home-root">
      <Screen
        edges={['top']}
        testID="home-screen"
        header={
          <SplashReveal track="homeGreeting" onLayout={fit.onHeaderLayout} testID="home-header">
            <HomeHeader
              date={formatWeekdayDate(nowMs)}
              greeting={greeting}
              unreadCount={unread.data ?? 0}
              onBellPress={() => router.push('/notifications')}
            />
          </SplashReveal>
        }
        footer={
          footer ? (
            <SplashReveal
              track="homeFooter"
              onLayout={fit.onFooterLayout}
              style={{ gap: fit.footerGap }}
              testID="home-footer"
            >
              {footer}
            </SplashReveal>
          ) : undefined
        }
        footerMode={fit.pinned ? 'pinned' : 'inline'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <SplashReveal
          track="homeContent"
          onLayout={fit.onContentLayout}
          style={{ gap: theme.space[16] }}
          testID="home-content"
        >
          <UrgentAnnouncementBanner />
          {issue ? (
            <MissedClockOutCard
              date={formatWeekdayShortDate(parseLocalDate(issue.date))}
              startTime={formatTime(issue.startedAt, timeZone)}
              onRequestCorrection={() => openCorrection(issue.date, issue.sessionId)}
              onLater={() => dismissIssue(issue.sessionId)}
            />
          ) : null}
          <BriefingHomeCard />
          {!model.online && !heroShowsOnDevice ? (
            <InlineBanner
              tone="brand"
              title={t('offline.title')}
              body={t('offline.body')}
              testID="home-offline"
            />
          ) : null}
          {model.online && statusQuery.isError && !model.statusLoaded ? (
            <InlineBanner
              tone="danger"
              icon={RefreshCw}
              title={t('statusError.title')}
              body={t('statusError.body')}
              action={{ label: t('statusError.retry'), onPress: () => void statusQuery.refetch() }}
            />
          ) : null}
          {/* The start splash's navy surface contracts onto the hero card. */}
          <SplashTarget id="homeHero">
            {heroLoading ? (
              <HomeHeroSkeleton />
            ) : (
              <HomeHero
                model={model}
                starting={flow.starting}
                jobSite={jobSite}
                jobSiteFromCache={!model.online}
                onChangeJobSite={() => flow.setSheet({ kind: 'sites' })}
                onOpenSync={() => router.push('/sync')}
              />
            )}
          </SplashTarget>
          {flags.flags.has('BREAK_DUE') && rules ? (
            <InlineBanner
              tone="warning"
              icon={Coffee}
              testID="home-break-due"
              title={
                flags.breakDueAfterMinutes === rules.breakDueAfterMinutes && totals.restTodaySec < 60
                  ? t('breakDue.title', { count: Math.round(rules.breakDueAfterMinutes / 6) / 10 })
                  : t('breakDue.titleExtended')
              }
              body={
                flags.breakDueAfterMinutes === rules.breakDueAfterMinutes
                  ? t('breakDue.body', { minutes: flags.breakRequiredMinutes ?? rules.requiredBreakMinutes })
                  : t('breakDue.bodyExtended', {
                      hours: hoursLabel(flags.breakDueAfterMinutes ?? rules.extendedBreakDueAfterMinutes),
                      minutes: flags.breakRequiredMinutes ?? rules.extendedRequiredBreakMinutes,
                    })
              }
            />
          ) : null}
          {flags.flags.has('NEAR_LIMIT') && rules ? (
            <InlineBanner
              tone="warning"
              icon={TriangleAlert}
              testID="home-near-limit"
              title={t('nearLimit.title', { count: Math.ceil(flags.secondsToLimit / 60) })}
              body={t('nearLimit.body', { hours: hoursLabel(rules.dailyLimitMinutes) })}
            />
          ) : null}
          {week ? (
            <WeekStrand
              testID="home-week"
              title={t('week.title')}
              total={formatDuration(week.totalMinutes)}
              target={tc('format.ofTarget', { value: formatDuration(week.targetMinutes) })}
              days={week.days}
              compact={running && height < COMPACT_WEEK_MAX_HEIGHT}
              onPress={() => router.push('/hours')}
            />
          ) : weekLoading ? (
            <WeekStrandSkeleton />
          ) : null}
          <SiteReportHomeCard sessionJobSite={derived.session?.jobSite} timeZone={timeZone} />
          {completedActions}
        </SplashReveal>

        <WorkStartedSheet
          visible={sheet?.kind === 'started'}
          date={started ? formatWeekdayShortDate(started.event.occurredAtMs) : ''}
          time={started ? formatTime(started.event.occurredAtMs, timeZone) : ''}
          jobSiteName={started?.event.jobSiteName}
          captured={started?.captured ?? false}
          flagged={started?.flagged ?? false}
          accuracyMeters={started?.accuracyMeters}
          address={started?.address ?? null}
          onClose={flow.closeStarted}
          onUndo={flow.undoStart}
        />
        <GpsUnavailableSheet
          visible={sheet?.kind === 'gps'}
          reason={sheet?.kind === 'gps' ? sheet.reason : 'timeout'}
          supervisorName={supervisor?.name}
          retrying={flow.retrying}
          onRetry={flow.retryFix}
          onStartFlagged={flow.startFlagged}
          onClose={() => flow.setSheet(null)}
        />
        <LocationPermissionSheet
          visible={sheet?.kind === 'permission'}
          supervisorName={supervisor?.name}
          supervisorPhone={supervisor?.phone}
          onOpenSettings={flow.openSettings}
          onClose={() => flow.setSheet(null)}
        />
        <StopWorkSheet
          visible={sheet?.kind === 'stop'}
          worked={tc('format.hoursValue', { value: stopSummary.worked })}
          range={stopSummary.range}
          breakTotal={tc('format.hoursValue', { value: stopSummary.breakTotal })}
          jobSiteName={stopSummary.jobSiteName}
          location={flow.stopLocation}
          confirming={flow.confirmingStop}
          onConfirm={flow.confirmStop}
          onKeepWorking={flow.keepWorking}
        />
        <StillWorkingSheet
          visible={flow.limitOpen}
          limitHours={rules ? hoursLabel(rules.dailyLimitMinutes) : ''}
          since={derived.session ? formatTime(derived.session.startMs, timeZone) : ''}
          autoStopsAtMidnight={rules?.autoStopUnconfirmedAtMidnight ?? false}
          busy={flow.limitBusy}
          onStopNow={flow.stopNowAtLimit}
          onStoppedEarlier={flow.stoppedEarlier}
          onStillWorking={flow.confirmStillWorking}
        />
        <JobSitePickerSheet
          visible={sheet?.kind === 'sites'}
          sites={sites}
          selectedId={jobSite?.id}
          loading={sitesLoading}
          onSelect={(site) => {
            pick(site);
            flow.setSheet(null);
          }}
          onClose={() => flow.setSheet(null)}
        />
        <ConfirmDialog
          visible={sheet?.kind === 'notify'}
          tone="primary"
          icon={Bell}
          title={t('notifyPrompt.title')}
          body={t('notifyPrompt.body')}
          confirmLabel={t('notifyPrompt.allow')}
          cancelLabel={t('notifyPrompt.notNow')}
          onConfirm={flow.allowNotifications}
          onCancel={flow.declineNotifications}
        />
      </Screen>
    </View>
  );
}

/** The quiet line under Start Work: what happens to the location, or what to expect while locating. */
function Hint({ text, icon }: { text: string; icon: LucideIcon | null }) {
  const theme = useTheme();
  return (
    <View style={[styles.hint, { gap: theme.space[8] }]}>
      {icon ? <Icon icon={icon} size={theme.size.iconSm} color={theme.colors.textTertiary} /> : null}
      <Text variant="labelCaption" color="textTertiary" style={styles.hintText}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  hintText: { textAlign: 'center', flexShrink: 1 },
});
