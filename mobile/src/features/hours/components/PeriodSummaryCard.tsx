import { StyleSheet, View } from 'react-native';

import { Card, StrandProgress, Text } from '@/components';
import type { ColorName } from '@/theme';
import { useTheme } from '@/theme';

export interface SummaryStat {
  label: string;
  value: string;
  color?: ColorName;
}

export interface PeriodSummaryCardProps {
  /** Counted time ("25:19"). */
  total: string;
  /** "of 40:00 h". */
  target: string;
  /** "63 %". */
  percent: string;
  countedMinutes: number;
  targetMinutes: number;
  /** Week: one caption line ("Remaining 14:41 h", "Overtime 0:00 h"). */
  captions?: string[];
  /** Month: three labelled values (overtime, breaks, work days). */
  stats?: SummaryStat[];
  accessibilityLabel: string;
  testID?: string;
}

/** Total against the target with the strand progress (hours/week, hours/month). */
export function PeriodSummaryCard({
  total,
  target,
  percent,
  countedMinutes,
  targetMinutes,
  captions,
  stats,
  accessibilityLabel,
  testID,
}: PeriodSummaryCardProps) {
  const theme = useTheme();
  return (
    <Card testID={testID}>
      <View style={{ gap: theme.space[8] }}>
        <View
          style={[styles.totalRow, { gap: theme.space[6] }]}
          accessible
          accessibilityLabel={accessibilityLabel}
        >
          <Text variant="displayNumeral">{total}</Text>
          <Text
            variant="bodyStrong"
            color="textSecondary"
            style={[styles.flex, styles.target]}
            numberOfLines={1}
          >
            {target}
          </Text>
          <Text variant="bodyStrong" style={styles.target}>
            {percent}
          </Text>
        </View>
        <StrandProgress value={countedMinutes} target={targetMinutes} />
        {captions?.length ? (
          <View style={[styles.captions, { columnGap: theme.space[12] }]}>
            {captions.map((caption) => (
              <Text key={caption} variant="labelCaption" color="textTertiary">
                {caption}
              </Text>
            ))}
          </View>
        ) : null}
        {stats?.length ? (
          <View style={[styles.stats, { gap: theme.space[12], marginTop: theme.space[4] }]}>
            {stats.map((stat) => (
              <View
                key={stat.label}
                style={styles.flex}
                accessible
                accessibilityLabel={`${stat.label} ${stat.value}`}
              >
                <Text variant="labelCaption" color="textTertiary" numberOfLines={1}>
                  {stat.label}
                </Text>
                <Text variant="bodyStrong" color={stat.color ?? 'textPrimary'} numberOfLines={1}>
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  totalRow: { flexDirection: 'row', alignItems: 'flex-end' },
  target: { paddingBottom: 2 },
  flex: { flex: 1 },
  captions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  stats: { flexDirection: 'row' },
});
