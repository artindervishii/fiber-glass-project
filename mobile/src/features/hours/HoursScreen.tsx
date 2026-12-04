import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, View } from 'react-native';

import { ListGroup, Screen, ScreenHeader, SegmentedControl, Skeleton, TimesheetRow } from '@/components';
import { isLanguage } from '@/i18n';
import { formatDuration, formatMonth, formatWeekLabel, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useEmployeeTimeZone, useTimesheetMonth, useTimesheetWeek } from './api';
import { EmptyWeekCard } from './components/EmptyWeekCard';
import { MonthCalendar } from './components/MonthCalendar';
import { PeriodNavigator } from './components/PeriodNavigator';
import { PeriodSummaryCard } from './components/PeriodSummaryCard';
import { QueryView } from './components/QueryView';
import { isPastPeriod, monthStart, weekStartOf } from './period';
import {
  countedMinutes,
  dayRowModel,
  isEmptyPeriod,
  percentOfTarget,
  type DayRowModel,
} from './presentation';
import type { TimesheetMonth, TimesheetWeek } from './types';
import { useHoursNavigation, type HoursMode } from './useHoursNavigation';
import { useToday } from './useToday';

/** Hours tab: week list or month calendar with totals from the server (hours/week, hours/month). */
export function HoursScreen() {
  const { t } = useTranslation('hours');
  const theme = useTheme();
  const today = useToday();
  const nav = useHoursNavigation(today);
  const week = useTimesheetWeek(nav.weekStart);
  const month = useTimesheetMonth(nav.month);
  const active = nav.mode === 'week' ? week : month;

  return (
    <Screen
      edges={['top']}
      header={<ScreenHeader title={t('title')} />}
      gap={theme.space[12]}
      refreshControl={
        <RefreshControl
          refreshing={active.isRefetching && !active.isPending}
          onRefresh={() => void active.refetch()}
          tintColor={theme.colors.textSecondary}
          colors={[theme.colors.textPrimary]}
          progressBackgroundColor={theme.colors.surfaceRaised}
        />
      }
      testID="hours-screen"
    >
      <SegmentedControl<HoursMode>
        options={[
          { value: 'week', label: t('mode.week') },
          { value: 'month', label: t('mode.month') },
        ]}
        value={nav.mode}
        onChange={nav.setMode}
        testID="hours-mode"
      />
      <PeriodNavigator
        label={
          nav.mode === 'week'
            ? formatWeekLabel(parseLocalDate(nav.weekStart))
            : formatMonth(monthStart(nav.month))
        }
        previousLabel={t(nav.mode === 'week' ? 'nav.previousWeek' : 'nav.previousMonth')}
        nextLabel={t(nav.mode === 'week' ? 'nav.nextWeek' : 'nav.nextMonth')}
        onPrevious={nav.previous}
        onNext={nav.next}
        canGoNext={nav.canGoNext}
      />
      {nav.mode === 'week' ? (
        <QueryView query={week} loading={<LoadingSkeleton />} testID="hours">
          {(data) => <WeekContent week={data} today={today} />}
        </QueryView>
      ) : (
        <QueryView query={month} loading={<LoadingSkeleton />} testID="hours">
          {(data) => <MonthContent month={data} today={today} />}
        </QueryView>
      )}
    </Screen>
  );
}

function WeekContent({ week, today }: { week: TimesheetWeek; today: Date }) {
  const { t, i18n } = useTranslation(['hours', 'leave', 'common']);
  const router = useRouter();
  const timeZone = useEmployeeTimeZone();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const counted = countedMinutes(week);
  const percent = percentOfTarget(counted, week.targetMinutes);
  const past = isPastPeriod(week.endDate, today);
  const isCurrentWeek = week.startDate === weekStartOf(today);
  const openDay = (date: string) => router.push({ pathname: '/hours/day/[date]', params: { date } });

  return (
    <>
      <PeriodSummaryCard
        total={formatDuration(counted)}
        target={t('common:format.ofTarget', { value: formatDuration(week.targetMinutes) })}
        percent={t('hours:summary.percent', { value: percent })}
        countedMinutes={counted}
        targetMinutes={week.targetMinutes}
        captions={[
          t(past ? 'hours:summary.missing' : 'hours:summary.remaining', {
            value: formatDuration(week.remainingMinutes),
          }),
          t('hours:summary.overtime', { value: formatDuration(week.overtimeMinutes) }),
        ]}
        accessibilityLabel={t('hours:summary.a11y', {
          counted: formatDuration(counted),
          target: formatDuration(week.targetMinutes),
          percent,
        })}
        testID="hours-week-summary"
      />
      {isCurrentWeek && isEmptyPeriod(week.days) ? (
        <EmptyWeekCard days={week.days} onGoHome={() => router.navigate('/')} />
      ) : (
        <ListGroup testID="hours-week-days">
          {week.days.map((day) => (
            <WeekRow key={day.date} row={dayRowModel(day, { t, timeZone, language })} onPress={openDay} />
          ))}
        </ListGroup>
      )}
    </>
  );
}

function MonthContent({ month, today }: { month: TimesheetMonth; today: Date }) {
  const { t } = useTranslation(['hours', 'common']);
  const router = useRouter();
  const counted = countedMinutes(month);
  const percent = percentOfTarget(counted, month.targetMinutes);
  const past = isPastPeriod(month.endDate, today);
  const overtime = month.overtimeMinutes;
  const missing = past && month.remainingMinutes > 0;

  return (
    <>
      <PeriodSummaryCard
        total={formatDuration(counted)}
        target={t('common:format.ofTarget', { value: formatDuration(month.targetMinutes) })}
        percent={t('summary.percent', { value: percent })}
        countedMinutes={counted}
        targetMinutes={month.targetMinutes}
        stats={[
          missing
            ? {
                label: t('summary.missingLabel'),
                value: t('summary.minusValue', { value: formatDuration(month.remainingMinutes) }),
                color: 'statusDangerText',
              }
            : {
                label: t('summary.overtimeLabel'),
                value:
                  overtime > 0
                    ? t('summary.plusValue', { value: formatDuration(overtime) })
                    : t('summary.hoursValue', { value: formatDuration(0) }),
                color: overtime > 0 ? 'statusSuccessText' : 'textPrimary',
              },
          {
            label: t('summary.breaksLabel'),
            value: t('summary.hoursValue', { value: formatDuration(month.breakMinutes) }),
          },
          {
            label: t('summary.workDaysLabel'),
            value: t('summary.workDaysValue', { worked: month.workedDays, total: month.workingDays }),
          },
        ]}
        accessibilityLabel={t('summary.a11y', {
          counted: formatDuration(counted),
          target: formatDuration(month.targetMinutes),
          percent,
        })}
        testID="hours-month-summary"
      />
      <MonthCalendar
        month={month.month}
        days={month.days}
        onDayPress={(date) => router.push({ pathname: '/hours/day/[date]', params: { date } })}
      />
    </>
  );
}

/** A day of the week list on the shared TimesheetRow (plain row inside the ListGroup). */
function WeekRow({ row, onPress }: { row: DayRowModel; onPress: (date: string) => void }) {
  const press = row.pressable ? () => onPress(row.date) : undefined;
  const testID = `day-${row.date}`;
  if (row.variant === 'compact') {
    return (
      <TimesheetRow weekday={row.weekday} offDayCaption={row.caption ?? ''} onPress={press} testID={testID} />
    );
  }
  return (
    <TimesheetRow
      weekday={row.weekday}
      day={row.day}
      range={row.range ?? row.caption}
      breakLabel={row.range ? row.caption : undefined}
      total={row.total ?? ''}
      totalTone={row.totalTone === 'danger' ? 'danger' : undefined}
      status={row.chip}
      today={row.today}
      onPress={press}
      accessibilityLabel={row.accessibilityLabel}
      testID={testID}
    />
  );
}

function LoadingSkeleton() {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[12] }} testID="hours-loading">
      <Skeleton height={122} radius={theme.radius.card} />
      <Skeleton height={380} radius={theme.radius.card} />
    </View>
  );
}
