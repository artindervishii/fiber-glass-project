import { StyleSheet, View } from 'react-native';

import {
  SkeletonCard,
  SkeletonChip,
  SkeletonGroup,
  SkeletonIcon,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonText,
} from '@/components';
import { useTheme } from '@/theme';

/** A grouped NotificationRow: icon on the first line, the title beside the time, two lines of body. */
function NotificationRowSkeleton({ titleWidth }: { titleWidth: `${number}%` }) {
  const theme = useTheme();
  return (
    <SkeletonRow
      align="start"
      minHeight={0}
      gap={theme.space[2]}
      leading={
        <View style={[styles.iconSlot, { height: theme.text.titleRow.style.lineHeight }]}>
          <SkeletonIcon />
        </View>
      }
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <SkeletonText variant="titleRow" width={titleWidth} style={styles.flex} />
        <SkeletonText variant="numeralCaption" width={36} />
      </View>
      <SkeletonText variant="bodySmall" lines={2} width="55%" />
    </SkeletonRow>
  );
}

const FIRST_GROUP: `${number}%`[] = ['70%', '55%', '80%'];
const SECOND_GROUP: `${number}%`[] = ['60%', '75%'];

/** Notification centre: two day groups of rows. */
export function NotificationListSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[20]} testID="notifications-loading">
      <SkeletonListGroup title titleWidth="30%">
        {FIRST_GROUP.map((width, index) => (
          <NotificationRowSkeleton key={index} titleWidth={width} />
        ))}
      </SkeletonListGroup>
      <SkeletonListGroup title titleWidth="22%">
        {SECOND_GROUP.map((width, index) => (
          <NotificationRowSkeleton key={index} titleWidth={width} />
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** Company news: the company line, the title, the body and the event card. */
export function NewsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="company-news-loading">
      <View style={[styles.row, styles.center, { gap: theme.space[12] }]}>
        <SkeletonIcon size={theme.size.icon} />
        <View style={styles.flex}>
          <SkeletonText variant="bodyStrong" width="45%" />
          <SkeletonText variant="labelCaption" width="70%" />
        </View>
      </View>
      <SkeletonChip width={80} />
      <SkeletonText variant="headingH1" lines={2} width="60%" />
      <SkeletonText variant="bodyDefault" lines={4} width="45%" />
      <SkeletonCard>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <SkeletonIcon size={theme.size.icon} />
          <View style={styles.flex}>
            <SkeletonText variant="bodyStrong" width="50%" />
            <SkeletonText variant="labelCaption" width="35%" />
          </View>
        </View>
      </SkeletonCard>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
  flex: { flex: 1 },
  iconSlot: { justifyContent: 'center' },
});
