import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  buildMonthGrid,
  Skeleton,
  SkeletonCard,
  SkeletonChip,
  SkeletonGroup,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonStat,
  SkeletonText,
} from '@/components';
import { useTheme } from '@/theme';

import { monthStart } from '../period';

/** StrandProgress: a 14 px row with a 4 px track. */
const STRAND_HEIGHT = 14;
const STRAND_TRACK = 4;
/** Day column of the grouped week list (TimesheetRow). */
const DAY_COLUMN = 40;
/** SessionTimeline: marker, its slot (the first line's height) and the time column. */
const TIMELINE_MARKER = 14;
const TIMELINE_SLOT = 22;
const TIMELINE_TIME = 48;
const WORK_DAYS = 5;
const WEEKEND_DAYS = 2;

/** PeriodSummaryCard: the total against the target, the strand, then captions (week) or three stats (month). */
export function PeriodSummarySkeleton({ mode }: { mode: 'week' | 'month' }) {
  const theme = useTheme();
  return (
    <SkeletonCard gap={theme.space[8]}>
      <View style={[styles.row, styles.bottom, { gap: theme.space[6] }]}>
        <SkeletonText variant="displayNumeral" width={88} />
        <SkeletonText variant="bodyStrong" width="45%" style={styles.flex} />
      </View>
      <View style={[styles.strand, { height: STRAND_HEIGHT }]}>
        <Skeleton height={STRAND_TRACK} />
      </View>
      {mode === 'week' ? (
        <View style={[styles.row, styles.between]}>
          <SkeletonText variant="labelCaption" width={112} />
          <SkeletonText variant="labelCaption" width={104} />
        </View>
      ) : (
        <View style={[styles.row, { gap: theme.space[12], marginTop: theme.space[4] }]}>
          {[0, 1, 2].map((key) => (
            <SkeletonStat key={key} value="bodyStrong" style={styles.flex} />
          ))}
        </View>
      )}
    </SkeletonCard>
  );
}

/** One day of the grouped week list: day column, times and break, total (TimesheetRow). */
function WeekDaySkeleton() {
  const theme = useTheme();
  return (
    <SkeletonRow
      paddingVertical={theme.space[6]}
      minHeight={0}
      leading={
        <View style={{ width: DAY_COLUMN, paddingVertical: theme.space[2] }}>
          <SkeletonText variant="labelTab" width={24} align="center" />
          <SkeletonText variant="numeralRow" width={20} align="center" />
        </View>
      }
      trailing={<SkeletonText variant="numeralRow" width={40} />}
    >
      <SkeletonText variant="numeralBody" width="62%" />
      <SkeletonText variant="labelCaption" width="34%" />
    </SkeletonRow>
  );
}

/** A compact weekend row: the weekday and one caption. */
function OffDaySkeleton() {
  const theme = useTheme();
  return (
    <SkeletonRow
      paddingVertical={theme.space[12]}
      minHeight={0}
      leading={
        <View style={{ width: DAY_COLUMN, paddingVertical: theme.space[2] }}>
          <SkeletonText variant="labelTab" width={24} align="center" />
        </View>
      }
    >
      <SkeletonText variant="labelCaption" width="40%" />
    </SkeletonRow>
  );
}

/** Week view while it loads: the summary card and the seven days (five work days, the weekend compact). */
export function WeekSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[12]} testID="hours-loading">
      <PeriodSummarySkeleton mode="week" />
      <SkeletonListGroup>
        {Array.from({ length: WORK_DAYS }, (_, index) => (
          <WeekDaySkeleton key={`day-${index}`} />
        ))}
        {Array.from({ length: WEEKEND_DAYS }, (_, index) => (
          <OffDaySkeleton key={`off-${index}`} />
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** MonthCalendar: weekday header, as many week rows as the month has, and the legend. */
export function MonthCalendarSkeleton({ month }: { month: string }) {
  const theme = useTheme();
  const weeks = useMemo(() => buildMonthGrid(monthStart(month)), [month]);
  return (
    <SkeletonCard padding={theme.space[16]} gap={theme.space[8]}>
      <View style={styles.row}>
        {Array.from({ length: 7 }, (_, index) => (
          <SkeletonText key={index} variant="labelTab" width={20} align="center" style={styles.flex} />
        ))}
      </View>
      {weeks.map((week, row) => (
        <View key={row} style={styles.row}>
          {week.map((date, cell) => (
            <View
              key={cell}
              style={[
                styles.flex,
                styles.cell,
                { minHeight: theme.size.touchMinimum, paddingVertical: theme.space[4] },
              ]}
            >
              {date ? <SkeletonText variant="bodyStrong" width={18} align="center" /> : null}
            </View>
          ))}
        </View>
      ))}
      <View style={[styles.row, { gap: theme.space[16], marginTop: theme.space[4] }]}>
        {[64, 48, 56, 44].map((width) => (
          <SkeletonText key={width} variant="labelCaption" width={width} />
        ))}
      </View>
    </SkeletonCard>
  );
}

/** Month view while it loads: the summary card with its three figures, and the calendar. */
export function MonthSkeleton({ month }: { month: string }) {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[12]} testID="hours-loading">
      <PeriodSummarySkeleton mode="month" />
      <MonthCalendarSkeleton month={month} />
    </SkeletonGroup>
  );
}

/** Day details: the total card with its chip, the session timeline card, then the detail rows. */
export function DayDetailsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="day-details-loading">
      <SkeletonCard>
        <View style={[styles.row, styles.center, { gap: theme.space[12] }]}>
          <View style={[styles.flex, { gap: theme.space[2] }]}>
            <SkeletonText variant="labelCaption" width="35%" />
            <SkeletonText variant="displayNumeral" width={120} />
          </View>
          <SkeletonChip />
        </View>
      </SkeletonCard>
      <TimelineSkeleton />
      <DetailRowsSkeleton rows={3} />
    </SkeletonGroup>
  );
}

/** SessionTimeline: a card of entries, each a marker, a time, a title and a caption. */
export function TimelineSkeleton({ entries = 3 }: { entries?: number }) {
  const theme = useTheme();
  return (
    <SkeletonCard padding={theme.space[16]} gap={theme.space[20]}>
      {Array.from({ length: entries }, (_, index) => (
        <View key={index} style={[styles.row, { gap: theme.space[12] }]}>
          <View style={[styles.strand, { width: TIMELINE_MARKER, height: TIMELINE_SLOT }]}>
            <Skeleton width={TIMELINE_MARKER} height={TIMELINE_MARKER} radius={theme.radius.full} />
          </View>
          <SkeletonText variant="titleRow" width={44} style={{ minWidth: TIMELINE_TIME }} />
          <View style={styles.flex}>
            <SkeletonText variant="bodyStrong" width="55%" />
            <SkeletonText variant="labelCaption" width="70%" />
          </View>
        </View>
      ))}
    </SkeletonCard>
  );
}

/** A ListGroup of DetailRows: label left, value right, 48 px each. */
export function DetailRowsSkeleton({ rows, title = false }: { rows: number; title?: boolean }) {
  const theme = useTheme();
  return (
    <SkeletonListGroup title={title}>
      {Array.from({ length: rows }, (_, index) => (
        <SkeletonRow
          key={index}
          paddingVertical={theme.space[4]}
          minHeight={theme.size.touchMinimum}
          trailing={<SkeletonText variant="bodyStrong" width={88} align="right" />}
        >
          <SkeletonText variant="bodyDefault" width="50%" />
        </SkeletonRow>
      ))}
    </SkeletonListGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  bottom: { alignItems: 'flex-end' },
  center: { alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  flex: { flex: 1 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  strand: { justifyContent: 'center' },
});
