import { StyleSheet, View } from 'react-native';

import {
  Skeleton,
  SkeletonCard,
  SkeletonChip,
  SkeletonGroup,
  SkeletonStat,
  SkeletonText,
} from '@/components';
import { DetailRowsSkeleton } from '@/features/hours/components/HoursSkeletons';
import { useTheme } from '@/theme';

/** ApprovalSteps' step marker and ResultHeader's success badge. */
const STEP_DOT = 24;
const BADGE = 56;
const RECORDED_VALUES = 3;
const REASON_ROWS = 2;

/** A form field: its label and the 48 px input (TextField, BreakStepper). */
function FieldSkeleton({ labelWidth = '50%', gap }: { labelWidth?: `${number}%`; gap: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.flex, { gap }]}>
      <SkeletonText variant="labelField" width={labelWidth} />
      <Skeleton height={theme.size.input} radius={theme.radius.control} />
    </View>
  );
}

/** Correction form: the recorded values, the two times, the break and the reason choices. */
export function CorrectionFormSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[12]} testID="correction-form-loading">
      {/* RecordedCard: sunken, with an outline and 12 px above and below. */}
      <SkeletonCard
        tone="sunken"
        gap={theme.space[8]}
        style={{ paddingVertical: theme.space[12], borderColor: theme.colors.borderDefault }}
      >
        <SkeletonText variant="labelSection" width="55%" />
        <View style={[styles.row, { gap: theme.space[12] }]}>
          {Array.from({ length: RECORDED_VALUES }, (_, index) => (
            <SkeletonStat key={index} value="bodyStrong" style={styles.flex} />
          ))}
        </View>
      </SkeletonCard>
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <FieldSkeleton gap={theme.space[8]} />
        <FieldSkeleton gap={theme.space[8]} />
      </View>
      <FieldSkeleton labelWidth="35%" gap={theme.space[6]} />
      <View style={{ gap: theme.space[6] }}>
        <SkeletonText variant="labelField" width="30%" />
        <View style={{ gap: theme.space[8] }}>
          {Array.from({ length: REASON_ROWS }, (_, row) => (
            <View key={row} style={[styles.row, { gap: theme.space[8] }]}>
              <Skeleton height={theme.size.choiceChip} radius={theme.radius.control} style={styles.flex} />
              <Skeleton height={theme.size.choiceChip} radius={theme.radius.control} style={styles.flex} />
            </View>
          ))}
        </View>
      </View>
    </SkeletonGroup>
  );
}

/** ResultHeader: the success badge beside the title and the date. */
function ResultHeaderSkeleton() {
  const theme = useTheme();
  return (
    <View style={[styles.row, styles.center, { gap: theme.space[16], paddingTop: theme.space[24] }]}>
      <Skeleton width={BADGE} height={BADGE} radius={theme.radius.full} />
      <View style={styles.flex}>
        <SkeletonText variant="headingH2" width="60%" />
        <SkeletonText variant="bodyDefault" width="45%" />
      </View>
    </View>
  );
}

/** ApprovalSteps: the title with the status chip, then the steps. */
function ApprovalStepsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonCard padding={theme.space[16]} gap={theme.space[6]}>
      <View style={[styles.row, styles.center, { gap: theme.space[12] }]}>
        <SkeletonText variant="labelGroup" width="40%" style={styles.flex} />
        <SkeletonChip />
      </View>
      {[0, 1, 2].map((key) => (
        <View key={key} style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[8] }]}>
          <Skeleton width={STEP_DOT} height={STEP_DOT} radius={theme.radius.full} />
          <View style={styles.flex}>
            <SkeletonText variant="bodyStrong" width="50%" />
            <SkeletonText variant="labelCaption" width="65%" />
          </View>
        </View>
      ))}
    </SkeletonCard>
  );
}

/** Correction status: the date (or the "sent" header), the requested values and the approval steps. */
export function CorrectionStatusSkeleton({ sent }: { sent: boolean }) {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="correction-status-loading">
      {sent ? <ResultHeaderSkeleton /> : <SkeletonText variant="headingTitle" width="50%" />}
      <DetailRowsSkeleton rows={3} />
      <ApprovalStepsSkeleton />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
  flex: { flex: 1 },
});
