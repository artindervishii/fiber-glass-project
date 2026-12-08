import { router, useFocusEffect } from 'expo-router';
import { CircleCheck, MapPin, MapPinOff, RefreshCw, Smartphone, TriangleAlert } from 'lucide-react-native';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton, HeroCard, Icon, Screen, Text, WeekStrand, type HeroFooter } from '@/components';
import { useCurrentUser } from '@/features/auth';
import { useMyProfile } from '@/features/profile/api';
import { formatDuration, formatTime, formatWeekdayDate } from '@/i18n/format';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { daySummary } from './derive';
import { useAttendanceModel, useHomeWeek } from './useAttendanceModel';

/** "Work completed" after Stop Work (design/screens/home/f-work-completed, field/completed-offline, field/stopped-at-10h-check). */
export function WorkCompletedScreen() {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  const { t: tc } = useTranslation('common');
  const user = useCurrentUser();
  const profile = useMyProfile();
  const model = useAttendanceModel();
  const events = useOfflineStore((s) => s.events);
  const { derived, totals, timeZone } = model;
  const last = derived.lastCompleted;
  const week = useHomeWeek(model, {
    today: t('week.today'),
    leave: t('week.leave'),
    open: t('week.open'),
    hours: (value) => t('week.a11yHours', { value }),
    day: (day, value) => t('week.a11yDay', { day, value }),
  });

  // Nothing finished today (e.g. the stop was undone elsewhere): back to Home.
  useFocusEffect(
    useCallback(() => {
      if (!last) router.replace('/');
    }, [last]),
  );

  const goHome = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const firstName = profile.data?.firstName ?? user?.displayName.split(' ')[0] ?? '';
  const rules = derived.rules;
  const workedMin = totals.workedTodaySec / 60;
  // The total is the day's, so start, end and break are the day's too: they add up to it.
  const day = daySummary(derived, totals);
  const reachedLimit = rules ? workedMin >= rules.dailyLimitMinutes - 1 : false;
  const target = derived.targetMinutes ?? rules?.overtimeAfterMinutes;
  const overtimeMin = target !== undefined ? Math.max(0, workedMin - target) : 0;

  const stopEvent = last?.stopClientEventId
    ? events.find((e) => e.clientEventId === last.stopClientEventId)
    : events.findLast((e) => e.type === 'WORK_STOP');
  const waiting = stopEvent
    ? stopEvent.status === 'SAVED' || stopEvent.status === 'SENDING' || stopEvent.status === 'FAILED'
    : false;
  const syncedAt = stopEvent?.syncedAtMs ?? last?.endMs;
  const withLocation = (last?.stopLocationStatus ?? stopEvent?.location?.status) === 'CAPTURED';

  let footer: HeroFooter;
  if (reachedLimit) {
    footer = {
      icon: TriangleAlert,
      title: t('completed.limitTitle'),
      ...(overtimeMin >= 1
        ? { caption: t('completed.limitCaption', { duration: formatDuration(overtimeMin) }) }
        : {}),
    };
  } else if (waiting) {
    footer = model.online
      ? {
          icon: RefreshCw,
          title: t('hero.waitingToSync'),
          caption: t('hero.waitingToSyncCaption'),
          onPress: () => router.push('/sync'),
        }
      : {
          icon: Smartphone,
          title: t('hero.savedOnDevice'),
          caption: t('hero.savedOnDeviceCaption'),
          onPress: () => router.push('/sync'),
        };
  } else {
    const time = syncedAt ? formatTime(syncedAt, timeZone) : '';
    footer = {
      icon: withLocation ? MapPin : MapPinOff,
      title: last?.jobSite?.name ?? t('hero.savedAndSynced'),
      caption: withLocation
        ? t('completed.endSavedSynced', { time })
        : t('completed.endMissingSynced', { time }),
    };
  }

  return (
    <Screen
      testID="work-completed"
      footer={
        <>
          <AppButton label={t('completed.backHome')} onPress={goHome} testID="completed-home" />
          <AppButton
            label={t('completed.viewDetails')}
            variant="ghost"
            onPress={() =>
              router.push({ pathname: '/hours/day/[date]', params: { date: derived.totalsDay } })
            }
            testID="completed-details"
          />
        </>
      }
    >
      <View style={{ gap: theme.space[12], paddingTop: theme.space[12] }}>
        <Icon icon={CircleCheck} size={theme.size.icon} color={theme.colors.statusSuccessText} />
        <View>
          <Text variant="headingH1" accessibilityRole="header">
            {t('completed.title')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {reachedLimit
              ? t('completed.subtitleLong', { name: firstName })
              : t('completed.subtitle', { name: firstName })}
          </Text>
        </View>
      </View>
      <HeroCard
        state="completed"
        // A session that crossed midnight counts toward the day it started, so the total is that day's.
        label={t('completed.totalWorked', {
          date: formatWeekdayDate(day?.startMs ?? last?.startMs ?? model.nowMs),
        })}
        value={formatDuration(workedMin)}
        unit={t('hero.hours')}
        stats={
          last
            ? [
                { label: t('completed.start'), value: formatTime(day?.startMs ?? last.startMs, timeZone) },
                { label: t('completed.end'), value: formatTime(last.endMs, timeZone) },
                {
                  label: t('completed.break'),
                  value: tc('format.hoursValue', {
                    value: formatDuration((day?.breakSec ?? totals.breakTodaySec) / 60),
                  }),
                },
              ]
            : undefined
        }
        footer={footer}
      />
      {week ? (
        <WeekStrand
          title={t('week.title')}
          total={formatDuration(week.totalMinutes)}
          target={tc('format.ofTarget', { value: formatDuration(week.targetMinutes) })}
          days={week.days}
        />
      ) : null}
    </Screen>
  );
}
