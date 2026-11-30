import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, StatusChip, Text } from '@/components';
import { useTheme } from '@/theme';

import type { DayRowModel } from '../presentation';

const DAY_COLUMN = 40;
const FULL_ROW = 56;
const COMPACT_ROW = 42;
const DAY_RADIUS = 10;

/**
 * One day in the week list as drawn on hours/week: rows sit inside one grouped card, today's day
 * column is filled, weekends and days off collapse to one caption line.
 */
export function WeekDayRow({ row, onPress }: { row: DayRowModel; onPress?: (date: string) => void }) {
  const theme = useTheme();
  const compact = row.variant === 'compact';

  const content = (
    <View
      style={[
        styles.row,
        {
          gap: theme.space[12],
          paddingVertical: theme.space[6],
          minHeight: compact ? COMPACT_ROW : FULL_ROW,
        },
      ]}
    >
      <View
        style={[
          styles.dayColumn,
          {
            paddingVertical: theme.space[2],
            borderRadius: DAY_RADIUS,
            backgroundColor: row.today ? theme.colors.surfaceBrand : undefined,
          },
        ]}
      >
        <Text variant="labelTab" color={row.today ? 'textOnBrandSecondary' : 'textTertiary'} align="center">
          {row.weekday}
        </Text>
        {compact ? null : (
          <Text variant="numeralRow" color={row.today ? 'textOnBrand' : 'textPrimary'} align="center">
            {row.day}
          </Text>
        )}
      </View>
      {compact ? (
        <Text variant="labelCaption" color="textTertiary" style={styles.flex} numberOfLines={1}>
          {row.caption}
        </Text>
      ) : (
        <>
          <View style={[styles.flex, { gap: theme.space[2] }]}>
            {row.range ? (
              <Text variant="bodyStrong" numberOfLines={1}>
                {row.range}
              </Text>
            ) : null}
            {row.caption ? (
              <Text variant="labelCaption" color="textTertiary" numberOfLines={1}>
                {row.caption}
              </Text>
            ) : null}
            {row.chip ? <StatusChip {...row.chip} /> : null}
          </View>
          {row.total ? (
            <Text
              variant="numeralRow"
              color={row.totalTone === 'danger' ? 'statusDangerText' : 'textPrimary'}
              align="right"
            >
              {row.total}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );

  if (!row.pressable || !onPress) {
    return (
      <View accessible accessibilityLabel={row.accessibilityLabel} testID={`day-${row.date}`}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={`day-${row.date}`}
      onPress={() => {
        haptics.light();
        onPress(row.date);
      }}
      accessibilityRole="button"
      accessibilityLabel={row.accessibilityLabel}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  dayColumn: { width: DAY_COLUMN },
  flex: { flex: 1 },
});
