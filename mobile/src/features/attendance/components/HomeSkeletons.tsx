import { StyleSheet, View } from 'react-native';

import { Skeleton, SkeletonChip, SkeletonGroup, SkeletonIcon, SkeletonText } from '@/components';
import { useTheme } from '@/theme';

/** WeekStrand: seven day columns with a 14 px marker each. */
const WEEK_DAYS = 7;
const MARKER = 14;

/**
 * HeroCard before the first attendance status has arrived: the chip, "Worked today", the day total and the
 * job-site footer, in the card's own frame. Shown instead of a "Not working · 0:00" that may be wrong.
 */
export function HomeHeroSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup testID="home-hero-loading">
      <View
        style={[
          styles.card,
          {
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.surfaceDefault,
            borderColor: theme.colors.borderDefault,
            padding: theme.space[20],
          },
        ]}
      >
        <SkeletonChip width={104} style={{ marginBottom: theme.space[16] }} />
        <SkeletonText variant="labelSection" width="35%" />
        <View style={[styles.row, styles.bottom, { gap: theme.space[8] }]}>
          <SkeletonText variant="displayHero" width={96} />
          <SkeletonText variant="bodyMedium" width={44} style={{ marginBottom: theme.space[6] }} />
        </View>
        <View
          style={[
            styles.divider,
            { backgroundColor: theme.colors.borderDefault, marginVertical: theme.space[16] },
          ]}
        />
        <View
          style={[styles.row, styles.center, { gap: theme.space[12], minHeight: theme.size.touchMinimum }]}
        >
          <SkeletonIcon />
          <View style={styles.flex}>
            <SkeletonText variant="bodyStrong" width="55%" />
            <SkeletonText variant="labelCaption" width="40%" />
          </View>
        </View>
      </View>
    </SkeletonGroup>
  );
}

/** WeekStrand ("This week") while the week loads: the title line and seven day markers. */
export function WeekStrandSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup announce={false} testID="home-week-loading">
      <View
        style={[
          styles.card,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surfaceDefault,
            padding: theme.space[16],
            gap: theme.space[12],
          },
        ]}
      >
        <View style={[styles.row, styles.center, { gap: theme.space[12] }]}>
          <SkeletonText variant="bodyStrong" width="35%" style={styles.flex} />
          <SkeletonText variant="numeralRow" width={96} />
        </View>
        <View style={[styles.row, { marginHorizontal: -theme.space[8] }]}>
          {Array.from({ length: WEEK_DAYS }, (_, index) => (
            <View
              key={index}
              style={[styles.day, { gap: theme.space[4], paddingHorizontal: theme.space[2] }]}
            >
              <Skeleton width={MARKER} height={MARKER} radius={theme.radius.full} />
              <SkeletonText variant="labelStrandDay" width={18} align="center" />
              <SkeletonText variant="labelStrandValue" width={28} align="center" />
            </View>
          ))}
        </View>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, alignSelf: 'stretch' },
  row: { flexDirection: 'row' },
  bottom: { alignItems: 'flex-end' },
  center: { alignItems: 'center' },
  divider: { height: 1, alignSelf: 'stretch' },
  flex: { flex: 1 },
  day: { flex: 1, alignItems: 'center' },
});
