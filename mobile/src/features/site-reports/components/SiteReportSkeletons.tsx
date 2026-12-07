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

const ROW_WIDTHS: `${number}%`[] = ['55%', '65%', '45%'];
/** The weather choices sit two to a row. */
const WEATHER_ROWS = 2;

/** Site reports: rows of job site, status with the day, and the crew line. */
export function SiteReportsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup testID="site-reports-loading">
      <SkeletonListGroup>
        {ROW_WIDTHS.map((width, index) => (
          <SkeletonRow key={index} gap={theme.space[6]} chevron>
            <SkeletonText variant="bodyStrong" width={width} />
            <View style={[styles.row, styles.center, { gap: theme.space[8] }]}>
              <SkeletonChip width={88} />
              <SkeletonText variant="labelCaption" width={72} />
            </View>
            <SkeletonText variant="labelCaption" width="60%" />
          </SkeletonRow>
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

/** A Section's title (and caption) above its content. */
function SectionTitleSkeleton({ width, caption = false }: { width: `${number}%`; caption?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[2] }}>
      <SkeletonText variant="headingTitle" width={width} />
      {caption ? <SkeletonText variant="labelCaption" width="55%" /> : null}
    </View>
  );
}

/** One report: the site and project, status and day, then the weather, crew and work sections. */
export function SiteReportSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="site-report-loading">
      <View style={{ gap: theme.space[8] }}>
        <View style={{ gap: theme.space[2] }}>
          <SkeletonText variant="headingH1" width="60%" />
          <SkeletonText variant="bodyDefault" width="40%" />
        </View>
        <View style={[styles.row, styles.center, { gap: theme.space[8] }]}>
          <SkeletonChip width={72} />
          <SkeletonText variant="bodyStrong" width={88} />
        </View>
      </View>
      <View style={{ gap: theme.space[12] }}>
        <SectionTitleSkeleton width="30%" />
        {Array.from({ length: WEATHER_ROWS }, (_, row) => (
          <View key={row} style={[styles.row, { gap: theme.space[8] }]}>
            <Skeleton height={theme.size.choiceChip} radius={theme.radius.control} style={styles.flex} />
            <Skeleton height={theme.size.choiceChip} radius={theme.radius.control} style={styles.flex} />
          </View>
        ))}
      </View>
      <View style={{ gap: theme.space[12] }}>
        <SectionTitleSkeleton width="25%" caption />
        <SkeletonCard gap={theme.space[12]}>
          {[0, 1].map((key) => (
            <View key={key} style={[styles.row, styles.center, { gap: theme.space[12] }]}>
              <SkeletonText variant="bodyStrong" width="50%" style={styles.flex} />
              <SkeletonText variant="numeralBody" width={56} />
            </View>
          ))}
        </SkeletonCard>
      </View>
      <View style={{ gap: theme.space[12] }}>
        <SectionTitleSkeleton width="40%" />
        <SkeletonText variant="bodyDefault" lines={3} width="50%" />
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
  flex: { flex: 1 },
});
