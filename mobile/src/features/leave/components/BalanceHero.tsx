import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { Card, Text } from '@/components';
import { useTheme } from '@/theme';

import type { LeaveBalance } from '../types';

const BAR = 8;
const GAP = 2;
const DOT = 8;
const RING = 1.5;
/** Width in dp, divided by the font scale, below which the four figures sit two per row. */
const FOUR_COLUMNS_MIN_WIDTH = 380;

/**
 * Annual leave balance (leave/overview): remaining days, a split bar and four figures. Used days are the
 * ink colour, planned ones grey and pending ones amber; each figure repeats its colour as a dot.
 */
export function BalanceHero({ balance }: { balance: LeaveBalance }) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const total = Math.max(balance.totalDays, 1);
  const segments: { key: string; days: number; color: string }[] = [
    { key: 'used', days: balance.usedDays, color: theme.colors.actionPrimary },
    { key: 'planned', days: balance.approvedUpcomingDays, color: theme.colors.statusNeutral },
    { key: 'pending', days: balance.pendingDays, color: theme.colors.statusWarning },
  ];
  const stats: { key: string; label: string; value: number; color: string | null }[] = [
    { key: 'used', label: t('balance.used'), value: balance.usedDays, color: theme.colors.actionPrimary },
    {
      key: 'planned',
      label: t('balance.planned'),
      value: balance.approvedUpcomingDays,
      color: theme.colors.statusNeutral,
    },
    {
      key: 'pending',
      label: t('balance.pending'),
      value: balance.pendingDays,
      color: theme.colors.statusWarning,
    },
    // What is left is the empty track: an outlined dot.
    { key: 'left', label: t('balance.left'), value: balance.remainingDays, color: null },
  ];
  const fourColumns = windowWidth / Math.max(fontScale, 1) >= FOUR_COLUMNS_MIN_WIDTH;

  return (
    <Card testID="leave-balance">
      <View style={{ gap: theme.space[12] }}>
        <View
          accessible
          accessibilityLabel={t('balance.a11y', {
            year: balance.year,
            remaining: balance.remainingDays,
            total: balance.totalDays,
          })}
        >
          <Text variant="labelGroup" color="textSecondary">
            {t('balance.title', { year: balance.year })}
          </Text>
          <View style={[styles.baseline, { gap: theme.space[8] }]}>
            <Text variant="displayHero">{balance.remainingDays}</Text>
            <Text variant="bodyLarge" color="textSecondary" style={{ paddingBottom: theme.space[6] }}>
              {t('balance.daysOf', { count: balance.totalDays })}
            </Text>
          </View>
        </View>
        <View
          onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
          style={[styles.bar, { backgroundColor: theme.colors.surfaceSunken, gap: GAP }]}
          importantForAccessibility="no-hide-descendants"
        >
          {width > 0
            ? segments
                .filter((segment) => segment.days > 0)
                .map((segment) => (
                  <View
                    key={segment.key}
                    style={{
                      width: (segment.days / total) * width,
                      height: BAR,
                      backgroundColor: segment.color,
                    }}
                  />
                ))
            : null}
        </View>
        <View
          style={[styles.stats, { rowGap: theme.space[12], columnGap: fourColumns ? theme.space[16] : 0 }]}
        >
          {stats.map((stat) => (
            <View
              key={stat.key}
              style={fourColumns ? styles.statFlexible : styles.statHalf}
              accessible
              accessibilityLabel={`${stat.label} ${stat.value}`}
            >
              <View style={[styles.label, { gap: theme.space[6] }]}>
                <View
                  style={[
                    styles.dot,
                    stat.color
                      ? { backgroundColor: stat.color }
                      : { borderWidth: RING, borderColor: theme.colors.borderStrong },
                  ]}
                />
                <Text variant="labelCaption" color="textSecondary" style={styles.flex}>
                  {stat.label}
                </Text>
              </View>
              <Text variant="numeralRow">{stat.value}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  baseline: { flexDirection: 'row', alignItems: 'flex-end' },
  bar: { height: BAR, borderRadius: BAR / 2, flexDirection: 'row', overflow: 'hidden' },
  stats: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  flex: { flexShrink: 1 },
  // Four columns start from their label's width and share what is left; narrow screens use two per row.
  statFlexible: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  statHalf: { width: '50%' },
});
