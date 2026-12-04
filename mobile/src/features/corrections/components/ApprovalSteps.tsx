import { Check, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, StatusChip, Text, type StatusChipProps } from '@/components';
import { useTheme } from '@/theme';

export type StepState = 'done' | 'current' | 'upcoming' | 'failed';

export interface ApprovalStep {
  key: string;
  state: StepState;
  title: string;
  caption?: string;
}

const DOT = 24;
const INNER = 10;

function StepMarker({ state }: { state: StepState }) {
  const { colors } = useTheme();
  if (state === 'done' || state === 'failed') {
    const fill = state === 'done' ? colors.statusSuccess : colors.statusDanger;
    // The "on" colour of each status keeps the mark readable in both themes.
    const mark = state === 'done' ? colors.statusOnSuccess : colors.statusOnDanger;
    return (
      <View style={[styles.dot, { backgroundColor: fill }]}>
        <Icon icon={state === 'done' ? Check : X} size={16} color={mark} />
      </View>
    );
  }
  if (state === 'current') {
    return (
      <View style={[styles.dot, styles.ring, { borderColor: colors.statusWarning }]}>
        <View style={[styles.inner, { backgroundColor: colors.statusWarning }]} />
      </View>
    );
  }
  return <View style={[styles.dot, styles.ring, { borderColor: colors.borderStrong }]} />;
}

/** "Approval status" card: submitted, waiting for the supervisor, decision (hours/correction-submitted). */
export function ApprovalSteps({
  title,
  status,
  steps,
}: {
  title: string;
  status: Pick<StatusChipProps, 'label' | 'tone' | 'icon'>;
  steps: readonly ApprovalStep[];
}) {
  const theme = useTheme();
  return (
    <Card padding={theme.space[16]} testID="approval-steps">
      <View style={{ gap: theme.space[6] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <Text variant="labelGroup" color="textTertiary" style={styles.flex}>
            {title}
          </Text>
          <StatusChip {...status} />
        </View>
        {steps.map((step) => (
          <View
            key={step.key}
            style={[styles.step, { gap: theme.space[12], paddingVertical: theme.space[8] }]}
            accessible
            accessibilityLabel={[step.title, step.caption].filter(Boolean).join(', ')}
          >
            <StepMarker state={step.state} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" color={step.state === 'upcoming' ? 'textTertiary' : 'textPrimary'}>
                {step.title}
              </Text>
              {step.caption ? (
                <Text variant="labelCaption" color="textTertiary">
                  {step.caption}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  step: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 2 },
  inner: { width: INNER, height: INNER, borderRadius: INNER / 2 },
});
