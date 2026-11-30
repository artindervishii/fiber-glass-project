import { addDays, startOfISOWeek } from 'date-fns';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { buildMonthGrid, Card, haptics, Text } from '@/components';
import { isLanguage } from '@/i18n';
import { formatDate, formatWeekdayShort, toIsoDate } from '@/i18n/format';
import { useTheme, type ColorName } from '@/theme';

import { monthStart } from '../period';
import type { TimesheetDaySummary } from '../types';

/** Marker under a day number: recorded work, leave, a day off on a working day, or an open day. */
export type CalendarMarker = 'recorded' | 'leave' | 'dayOff' | 'open' | null;

export function calendarMarker(day: TimesheetDaySummary): CalendarMarker {
  switch (day.kind) {
    case 'RECORDED':
      return 'recorded';
    case 'LEAVE':
      return 'leave';
    case 'OPEN':
      return 'open';
    case 'OFF':
      // Weekends are plain; a holiday or other day off on a working day gets the grey dot.
      return day.dayType === 'WEEKEND' ? null : 'dayOff';
    default:
      return null;
  }
}

const CELL_HEIGHT = 44;
const CELL_RADIUS = 10;
const DOT = 7;
const SHAPE = 9;

function Marker({ marker }: { marker: Exclude<CalendarMarker, null> }) {
  const { colors } = useTheme();
  if (marker === 'leave') {
    return (
      <Svg width={SHAPE} height={SHAPE}>
        <Path d="M4.5 0 L9 4.5 L4.5 9 L0 4.5 Z" fill={colors.textAccent} />
      </Svg>
    );
  }
  if (marker === 'open') {
    return (
      <Svg width={SHAPE} height={SHAPE}>
        <Path d="M4.5 0.5 L9 8.5 L0 8.5 Z" fill={colors.statusDanger} />
      </Svg>
    );
  }
  return (
    <View
      style={{
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        backgroundColor: marker === 'recorded' ? colors.textPrimary : colors.borderStrong,
      }}
    />
  );
}

export interface MonthCalendarProps {
  /** "YYYY-MM". */
  month: string;
  days: readonly TimesheetDaySummary[];
  onDayPress: (date: string) => void;
}

/** Month grid with one marker per day and the legend (hours/month). */
export function MonthCalendar({ month, days, onDayPress }: MonthCalendarProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('hours');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const weeks = useMemo(() => buildMonthGrid(monthStart(month)), [month]);
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const weekStart = startOfISOWeek(monthStart(month));
  const weekdayLabels = Array.from({ length: 7 }, (_, i) =>
    formatWeekdayShort(addDays(weekStart, i), language).toLocaleUpperCase(i18n.language),
  );

  return (
    <Card padding={theme.space[16]} testID="month-calendar">
      <View style={{ gap: theme.space[8] }}>
        <View style={styles.week}>
          {weekdayLabels.map((label) => (
            <Text key={label} variant="labelTab" color="textTertiary" align="center" style={styles.cell}>
              {label}
            </Text>
          ))}
        </View>
        {weeks.map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((date, di) => {
              if (!date) return <View key={di} style={[styles.cell, { height: CELL_HEIGHT }]} />;
              const iso = toIsoDate(date);
              const day = byDate.get(iso);
              return <DayCell key={iso} iso={iso} date={date} day={day} onPress={onDayPress} />;
            })}
          </View>
        ))}
        <View
          style={[
            styles.legend,
            { columnGap: theme.space[16], rowGap: theme.space[4], marginTop: theme.space[4] },
          ]}
        >
          {(['recorded', 'leave', 'dayOff', 'open'] as const).map((marker) => (
            <View key={marker} style={[styles.legendItem, { gap: theme.space[6] }]}>
              <Marker marker={marker} />
              <Text variant="labelCaption" color="textSecondary">
                {t(`calendar.${marker}`)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

function DayCell({
  iso,
  date,
  day,
  onPress,
}: {
  iso: string;
  date: Date;
  day: TimesheetDaySummary | undefined;
  onPress: (date: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('hours');
  const today = day?.kind === 'TODAY';
  const marker = day ? calendarMarker(day) : null;
  const plain = !day || day.kind === 'FUTURE' || (day.kind === 'OFF' && day.dayType === 'WEEKEND');
  const color: ColorName = today ? 'actionOnPrimary' : plain ? 'textTertiary' : 'textPrimary';
  const pressable = Boolean(day) && day?.kind !== 'FUTURE';
  const label = [formatDate(date), marker ? t(`calendar.${marker}`) : null, today ? t('day.today') : null]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      disabled={!pressable}
      onPress={() => {
        haptics.light();
        onPress(iso);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !pressable }}
      testID={`calendar-${iso}`}
      style={({ pressed }) => [
        styles.cell,
        styles.dayCell,
        {
          height: CELL_HEIGHT,
          gap: theme.space[2],
          borderRadius: CELL_RADIUS,
          // Today on Action/Primary like the week list: navy in light mode, cyan in dark mode.
          backgroundColor: today
            ? theme.colors.actionPrimary
            : pressed
              ? theme.colors.surfacePressed
              : undefined,
        },
      ]}
    >
      <Text variant="bodyStrong" color={color} align="center">
        {date.getDate()}
      </Text>
      {marker && !today ? <Marker marker={marker} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  cell: { flex: 1 },
  dayCell: { alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
});
