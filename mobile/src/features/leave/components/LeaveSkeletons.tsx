import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  Skeleton,
  SkeletonCard,
  SkeletonChip,
  SkeletonGroup,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonText,
} from '@/components';
import { DetailRowsSkeleton } from '@/features/hours/components/HoursSkeletons';
import { useTheme } from '@/theme';

/** BalanceHero's split bar. */
const BAR = 8;
const DOT = 8;
/** Same switch as BalanceHero: below this width (dp ÷ font scale) the figures sit two per row. */
const FOUR_COLUMNS_MIN_WIDTH = 380;
const BALANCE_FIGURES = 4;
/** Rows a request list usually shows before it loads more. */
const HISTORY_ROWS = 6;
const AVATAR = 36;

/** BalanceHero: the year label, remaining days, the split bar and four figures. */
export function BalanceSkeleton() {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const fourColumns = width / Math.max(fontScale, 1) >= FOUR_COLUMNS_MIN_WIDTH;
  return (
    <SkeletonGroup testID="leave-balance-loading">
      <SkeletonCard gap={theme.space[12]}>
        <View>
          <SkeletonText variant="labelGroup" width="45%" />
          <View style={[styles.row, styles.bottom, { gap: theme.space[8] }]}>
            <SkeletonText variant="displayHero" width={56} />
            <SkeletonText variant="bodyLarge" width={96} style={{ paddingBottom: theme.space[6] }} />
          </View>
        </View>
        <Skeleton height={BAR} />
        <View
          style={[
            styles.row,
            styles.wrap,
            { rowGap: theme.space[12], columnGap: fourColumns ? theme.space[16] : 0 },
          ]}
        >
          {Array.from({ length: BALANCE_FIGURES }, (_, index) => (
            <View key={index} style={fourColumns ? styles.flex : styles.half}>
              <View style={[styles.row, styles.center, { gap: theme.space[6] }]}>
                <Skeleton width={DOT} height={DOT} radius={theme.radius.full} />
                <SkeletonText variant="labelCaption" width={48} />
              </View>
              <SkeletonText variant="numeralRow" width={20} />
            </View>
          ))}
        </View>
      </SkeletonCard>
    </SkeletonGroup>
  );
}

/** A grouped LeaveRequestRow: the type and its dates, the status chip on the right. */
function RequestRowSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonRow paddingVertical={theme.space[6]} minHeight={0} trailing={<SkeletonChip width={88} />}>
      <SkeletonText variant="bodyStrong" width="55%" />
      <SkeletonText variant="labelCaption" width="75%" />
    </SkeletonRow>
  );
}

/** The overview's request list: a section label and a few rows. */
export function LeaveRequestsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup announce={false} testID="leave-requests-loading">
      <SkeletonListGroup title titleWidth="25%" style={{ marginTop: theme.space[4] }}>
        {[0, 1, 2].map((key) => (
          <RequestRowSkeleton key={key} />
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** Every request ("See all"): one group of rows. */
export function LeaveHistorySkeleton() {
  return (
    <SkeletonGroup testID="leave-history-loading">
      <SkeletonListGroup>
        {Array.from({ length: HISTORY_ROWS }, (_, index) => (
          <RequestRowSkeleton key={index} />
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** One request: the type and number with the status chip, then the summary rows. */
export function LeaveDetailsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="leave-details-loading">
      <View style={[styles.row, styles.center, { gap: theme.space[12] }]}>
        <View style={styles.flex}>
          <SkeletonText variant="headingH2" width="55%" />
          <SkeletonText variant="labelCaption" width="30%" />
        </View>
        <SkeletonChip />
      </View>
      <DetailRowsSkeleton rows={4} />
    </SkeletonGroup>
  );
}

/** "Request sent": its summary rows and the reviewer card (the success header is drawn for real). */
export function LeaveSubmittedSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="leave-sent-loading">
      <DetailRowsSkeleton rows={4} />
      <SkeletonCard>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <Skeleton width={AVATAR} height={AVATAR} radius={theme.radius.full} />
          <View style={styles.flex}>
            <SkeletonText variant="titleRow" width="60%" />
            <SkeletonText variant="labelCaption" lines={2} width="50%" />
          </View>
        </View>
      </SkeletonCard>
    </SkeletonGroup>
  );
}

/** New request, first preview: the sunken working-days card (or the sick-leave chip). */
export function WorkingDaysSkeleton({ chip = false }: { chip?: boolean }) {
  const theme = useTheme();
  return (
    <SkeletonGroup announce={false} testID="leave-working-days-loading">
      {chip ? (
        <SkeletonChip width={120} />
      ) : (
        <SkeletonCard tone="sunken" gap={theme.space[4]}>
          <View style={[styles.row, styles.bottom, { gap: theme.space[8] }]}>
            <SkeletonText variant="displayNumeral" width={28} />
            <SkeletonText variant="labelButton" width={104} style={{ paddingBottom: theme.space[4] }} />
          </View>
          <SkeletonText variant="labelCaption" width="70%" />
        </SkeletonCard>
      )}
    </SkeletonGroup>
  );
}

/** New request: the balance line before the balance has loaded. */
export function BalanceLineSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup announce={false} testID="leave-balance-line-loading">
      <SkeletonCard gap={theme.space[2]}>
        <SkeletonText variant="labelCaption" width="40%" />
        <SkeletonText variant="bodyStrong" width="65%" />
      </SkeletonCard>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap' },
  bottom: { alignItems: 'flex-end' },
  center: { alignItems: 'center' },
  flex: { flex: 1 },
  half: { width: '50%' },
});
