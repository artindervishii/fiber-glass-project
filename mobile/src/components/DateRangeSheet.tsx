import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { isLanguage } from '@/i18n';
import { formatDate, formatDayRange, formatMonth, formatWeekdayShort, toIsoDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { AppButton } from './AppButton';
import { BottomSheet } from './BottomSheet';
import { haptics } from './haptics';
import { IconButton } from './Headers';
import { StatusChip } from './StatusChip';
import { Text } from './Text';

export interface DateRange {
  from: Date;
  to: Date;
}

export interface DateRangeSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Initial selection when the sheet opens. */
  from?: Date | null;
  to?: Date | null;
  /** Called on every change so the parent can preview working days (POST /me/leave-requests/preview). */
  onChange?: (range: { from: Date | null; to: Date | null }) => void;
  onApply: (range: DateRange) => void;
  /** Working days in the current selection, from the preview; null while unknown. */
  workingDays?: number | null;
  /** Note under the calendar ("Weekends and public holidays (25, 26 Dec) are not counted."). */
  note?: string;
  minDate?: Date;
  maxDate?: Date;
  /** "YYYY-MM-DD" days that are not working days (schedule days off, public holidays): drawn muted, still tappable. */
  offDays?: ReadonlySet<string>;
  /** First day of the month on show; called when the sheet opens and on every month step. */
  onMonthChange?: (month: Date) => void;
  testID?: string;
}

const DAY_CELL = 40;
const WEEK_STARTS_ON = 1;

/** Month grid starting on Monday; days outside the month are null. */
export function buildMonthGrid(month: Date): (Date | null)[][] {
  const first = startOfMonth(month);
  const start = startOfWeek(first, { weekStartsOn: WEEK_STARTS_ON });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: WEEK_STARTS_ON });
  const weeks: (Date | null)[][] = [];
  for (let cursor = start; !isAfter(cursor, end);) {
    const week: (Date | null)[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(isSameMonth(cursor, month) ? cursor : null);
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Next selection after tapping `day`: first tap starts a range, second closes it, a third starts over. */
export function nextRange(current: { from: Date | null; to: Date | null }, day: Date) {
  if (!current.from || current.to) return { from: day, to: null };
  if (isBefore(day, current.from)) return { from: day, to: null };
  return { from: current.from, to: day };
}

/** Date range picker sheet (board "Date range picker"). Full days only. */
export function DateRangeSheet({
  visible,
  onClose,
  from = null,
  to = null,
  onChange,
  onApply,
  workingDays = null,
  note,
  minDate,
  maxDate,
  offDays,
  onMonthChange,
  testID,
}: DateRangeSheetProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('common');
  const [range, setRange] = useState<{ from: Date | null; to: Date | null }>({ from, to });
  const [month, setMonth] = useState(() => startOfMonth(from ?? new Date()));

  // Start from the given selection each time the sheet opens (render-phase update, no effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setRange({ from, to });
      setMonth(startOfMonth(from ?? new Date()));
    }
  }

  const reportMonth = useEffectEvent((shown: Date) => onMonthChange?.(shown));
  useEffect(() => {
    if (visible) reportMonth(month);
  }, [visible, month]);

  const pickingEnd = Boolean(range.from && !range.to);
  const weeks = useMemo(() => buildMonthGrid(month), [month]);
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const weekStart = startOfWeek(month, { weekStartsOn: WEEK_STARTS_ON });
  const weekdayLabels = Array.from({ length: 7 }, (_, i) =>
    formatWeekdayShort(addDays(weekStart, i), language),
  );

  const select = (day: Date) => {
    haptics.selection();
    const next = nextRange(range, startOfDay(day));
    setRange(next);
    onChange?.(next);
  };

  const heading = range.from ? formatDayRange(range.from, range.to ?? range.from) : t('dateRange.title');

  const canGoBack = !minDate || isAfter(month, startOfMonth(minDate));
  const canGoForward = !maxDate || isBefore(month, startOfMonth(maxDate));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID={testID}
      footer={
        <AppButton
          label={t('dateRange.apply')}
          disabled={!range.from}
          onPress={() => {
            if (range.from) onApply({ from: range.from, to: range.to ?? range.from });
          }}
          testID={testID ? `${testID}-apply` : undefined}
        />
      }
    >
      <View style={[styles.headerRow, { gap: theme.space[8] }]}>
        <View style={styles.flex}>
          {/* Until a day is picked the heading itself reads "Select dates"; the caption would only repeat it. */}
          {range.from ? (
            <Text variant="labelCaption" color="textSecondary">
              {t('dateRange.title')}
            </Text>
          ) : null}
          <Text variant="headingH2" accessibilityLiveRegion="polite">
            {heading}
          </Text>
        </View>
        {workingDays !== null && range.from ? (
          <StatusChip
            tone="success"
            icon={Check}
            label={t('dateRange.workingDays', { count: workingDays })}
          />
        ) : null}
      </View>

      <View style={[styles.monthRow, { gap: theme.space[8] }]}>
        {canGoBack ? (
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('dateRange.previousMonth')}
            onPress={() => setMonth((m) => addMonths(m, -1))}
          />
        ) : (
          <View style={{ width: theme.size.touchMinimum }} />
        )}
        <Text variant="headingTitle" align="center" style={styles.flex}>
          {formatMonth(month)}
        </Text>
        {canGoForward ? (
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('dateRange.nextMonth')}
            onPress={() => setMonth((m) => addMonths(m, 1))}
          />
        ) : (
          <View style={{ width: theme.size.touchMinimum }} />
        )}
      </View>

      <View style={{ gap: theme.space[4] }}>
        <View style={styles.week}>
          {weekdayLabels.map((label) => (
            <Text key={label} variant="labelSection" color="textTertiary" align="center" style={styles.cell}>
              {label}
            </Text>
          ))}
        </View>
        {weeks.map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((day, di) => {
              if (!day) return <View key={di} style={styles.cell} />;
              const disabled = Boolean(
                (minDate && isBefore(day, startOfDay(minDate))) || (maxDate && isAfter(day, maxDate)),
              );
              const isFrom = range.from ? isSameDay(day, range.from) : false;
              const isTo = range.to ? isSameDay(day, range.to) : false;
              const inside = Boolean(
                range.from && range.to && isAfter(day, range.from) && isBefore(day, range.to),
              );
              const endpoint = isFrom || isTo;
              const spans = Boolean(range.from && range.to && !isSameDay(range.from, range.to));
              // The band overlaps its neighbours by 1 px so fractional cell widths leave no seams, and runs
              // half-way behind the first and last day so it meets them.
              const outerLeft = di === 0 ? 0 : -1;
              const outerRight = di === week.length - 1 ? 0 : -1;
              const band: ViewStyle | null = inside
                ? { left: outerLeft, right: outerRight }
                : spans && isFrom
                  ? { left: '50%', right: outerRight }
                  : spans && isTo
                    ? { left: outerLeft, right: '50%' }
                    : null;
              return (
                <Pressable
                  key={di}
                  disabled={disabled}
                  onPress={() => select(day)}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(day)}
                  accessibilityState={{ selected: endpoint || inside, disabled }}
                  hitSlop={{ top: theme.space[2], bottom: theme.space[2] }}
                  style={[styles.cell, styles.day, { height: DAY_CELL }]}
                >
                  {band ? (
                    <View
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        band,
                        // A neutral tonal band one step above the sheet in both themes; cyan stays off large fills.
                        { backgroundColor: theme.colors.actionSecondaryPressed },
                      ]}
                    />
                  ) : null}
                  {endpoint ? (
                    <View
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        { borderRadius: theme.radius.chip, backgroundColor: theme.colors.actionPrimary },
                      ]}
                    />
                  ) : null}
                  <Text
                    variant="numeralBody"
                    color={
                      endpoint
                        ? 'actionOnPrimary'
                        : disabled
                          ? 'textDisabled'
                          : offDays?.has(toIsoDate(day))
                            ? 'textTertiary'
                            : 'textPrimary'
                    }
                    align="center"
                  >
                    {day.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/*
        The line under the calendar keeps its height whether it shows the hint, the note or nothing, so the days
        never move between the first and the second tap (a quick second tap used to land a row off).
      */}
      <View testID="date-range-sheet-caption">
        <Caption text={note ?? t('dateRange.pickEnd')} shown={note ? !pickingEnd : pickingEnd} />
        {note && pickingEnd ? (
          <View style={StyleSheet.absoluteFill}>
            <Caption text={t('dateRange.pickEnd')} shown />
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}

/** A caption line under the calendar that keeps its space while hidden. */
function Caption({ text, shown }: { text: string; shown: boolean }) {
  return (
    <Text
      variant="labelCaption"
      color="textSecondary"
      style={shown ? undefined : styles.hidden}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { opacity: 0 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1 },
  day: { alignItems: 'center', justifyContent: 'center' },
});
