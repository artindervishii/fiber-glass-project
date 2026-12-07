import { StyleSheet, View } from 'react-native';

import {
  Skeleton,
  SkeletonCard,
  SkeletonChip,
  SkeletonGroup,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonText,
} from '@/components';
import { useTheme } from '@/theme';

/** A BriefingRow: the title, then the status chip beside the date. */
function BriefingRowSkeleton({ titleWidth }: { titleWidth: `${number}%` }) {
  const theme = useTheme();
  return (
    <SkeletonRow gap={theme.space[6]} chevron>
      <SkeletonText variant="bodyStrong" width={titleWidth} />
      <View style={[styles.row, styles.center, { gap: theme.space[8] }]}>
        <SkeletonChip width={104} />
        <SkeletonText variant="labelCaption" width={88} />
      </View>
    </SkeletonRow>
  );
}

/** Safety briefings: a labelled group of rows. */
export function BriefingsSkeleton() {
  return (
    <SkeletonGroup testID="briefings-loading">
      <SkeletonListGroup title titleWidth="30%">
        <BriefingRowSkeleton titleWidth="70%" />
        <BriefingRowSkeleton titleWidth="55%" />
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** One briefing: the title with its status, the content and the contact card. */
export function BriefingDetailSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="briefing-detail-loading">
      <View style={{ gap: theme.space[8] }}>
        <SkeletonText variant="headingH1" lines={2} width="55%" />
        <View style={[styles.row, styles.center, { gap: theme.space[8] }]}>
          <SkeletonChip width={104} />
          <SkeletonText variant="labelCaption" width={96} />
        </View>
      </View>
      <View style={{ gap: theme.space[12] }}>
        <SkeletonText variant="headingTitle" width="45%" />
        <SkeletonText variant="bodyDefault" lines={4} width="60%" />
        <SkeletonText variant="bodyDefault" lines={3} width="40%" />
      </View>
      <SkeletonCard tone="sunken" gap={theme.space[12]}>
        <View style={{ gap: theme.space[2] }}>
          <SkeletonText variant="titleRow" width="40%" />
          <SkeletonText variant="bodyDefault" lines={2} width="55%" />
        </View>
        <Skeleton height={theme.size.button} radius={theme.radius.control} />
      </SkeletonCard>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
});
