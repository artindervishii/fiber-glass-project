import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components';
import { useTheme, withAlpha, withWeight, type ColorName } from '@/theme';

import type { LeaveBalance } from '../types';

const BAR = 10;
const GAP = 2;
const STRAND_ALPHA = 0.4;
const HERO_RADIUS = 20;

/** Annual leave balance on the navy card: remaining days, a split bar and four figures (leave/overview). */
export function BalanceHero({ balance }: { balance: LeaveBalance }) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  const [width, setWidth] = useState(0);
  const total = Math.max(balance.totalDays, 1);
  const segments: { key: string; days: number; color: string }[] = [
    { key: 'used', days: balance.usedDays, color: theme.colors.surfaceDefault },
    { key: 'planned', days: balance.approvedUpcomingDays, color: theme.colors.navigationActiveIcon },
    { key: 'pending', days: balance.pendingDays, color: theme.colors.statusWarning },
  ];
  const stats: { key: string; label: string; value: number; color: ColorName }[] = [
    { key: 'used', label: t('balance.used'), value: balance.usedDays, color: 'textOnBrandMuted' },
    {
      key: 'planned',
      label: t('balance.planned'),
      value: balance.approvedUpcomingDays,
      color: 'navigationActiveIcon',
    },
    { key: 'pending', label: t('balance.pending'), value: balance.pendingDays, color: 'statusWarning' },
    { key: 'left', label: t('balance.left'), value: balance.remainingDays, color: 'textOnBrandMuted' },
  ];

  return (
    <View
      testID="leave-balance"
      style={[
        styles.card,
        {
          borderRadius: HERO_RADIUS,
          backgroundColor: theme.colors.surfaceBrand,
          // Dark mode outlines the card against the dark background; in light mode the edge is the card itself.
          borderColor: theme.scheme === 'dark' ? theme.colors.borderDefault : theme.colors.surfaceBrand,
          paddingVertical: theme.space[16] + theme.space[2],
          paddingHorizontal: theme.space[20],
          gap: theme.space[12],
        },
      ]}
    >
      <Svg width={220} height={190} style={styles.strand} pointerEvents="none">
        <Path
          d="M 0 178 C 61 152 79 85 140 68 C 201 51 192 25 210 0"
          stroke={withAlpha(theme.colors.brandFiberCyan, STRAND_ALPHA)}
          strokeWidth={1.5}
          fill="none"
        />
        <Circle cx={146} cy={66} r={4} fill={theme.colors.navigationActiveIcon} />
      </Svg>
      <View
        accessible
        accessibilityLabel={t('balance.a11y', {
          year: balance.year,
          remaining: balance.remainingDays,
          total: balance.totalDays,
        })}
      >
        <Text variant="labelGroup" color="textOnBrandMuted">
          {t('balance.title', { year: balance.year })}
        </Text>
        <View style={[styles.row, { gap: theme.space[8] }]}>
          <Text variant="displayTimer" color="textOnBrand">
            {balance.remainingDays}
          </Text>
          <Text
            variant="bodyLarge"
            color="textOnBrandMuted"
            style={[withWeight('bodyLarge', 600), { paddingBottom: theme.space[6] }]}
          >
            {t('balance.daysOf', { count: balance.totalDays })}
          </Text>
        </View>
      </View>
      <View
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.bar, { backgroundColor: theme.colors.overlayOnBrandDivider, gap: GAP }]}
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
      <View style={[styles.row, { gap: theme.space[8] }]}>
        {stats.map((stat) => (
          <View
            key={stat.key}
            style={styles.stat}
            accessible
            accessibilityLabel={`${stat.label} ${stat.value}`}
          >
            <Text variant="labelGroup" color={stat.color} numberOfLines={1}>
              {stat.label}
            </Text>
            <Text variant="numeralRow" color="textOnBrand">
              {stat.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  strand: { position: 'absolute', right: -10, bottom: -6 },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  // Columns start from their label's width and share what is left, so a long label ("Genommen") keeps its room.
  stat: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  bar: { height: BAR, borderRadius: BAR / 2, flexDirection: 'row', overflow: 'hidden' },
});
