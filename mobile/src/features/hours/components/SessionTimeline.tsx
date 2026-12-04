import { StyleSheet, View } from 'react-native';

import { Card, StrandMarker, Text, type StrandDayKind } from '@/components';
import { useTheme } from '@/theme';

import type { TimelineEntry, TimelineMarker } from '../timeline';

const MARKER = 14;
const LINE = 2;
const TIME_COLUMN = 48;
/** Height of the first text line, so the marker centres on it. */
const SLOT = 22;

/** The week strand's shapes: filled for clock-in and clock-out, ringed for a running session or a break, "!" for missing. */
const MARKER_KIND: Record<TimelineMarker, StrandDayKind> = {
  clock: 'recorded',
  break: 'break',
  running: 'today',
  missing: 'attention',
};

/** Clock-in, breaks and clock-out on a vertical line (hours/day-details). */
export function SessionTimeline({ entries }: { entries: readonly TimelineEntry[] }) {
  const theme = useTheme();
  return (
    <Card padding={theme.space[16]} testID="day-timeline">
      <View style={{ gap: theme.space[20] }}>
        {entries.map((entry, index) => (
          <View
            key={entry.key}
            style={[styles.row, { gap: theme.space[12] }]}
            accessible
            accessibilityLabel={[entry.time, entry.title, entry.caption].filter(Boolean).join(', ')}
            testID={`timeline-${entry.key}`}
          >
            {index < entries.length - 1 ? (
              <View
                style={[
                  styles.line,
                  { backgroundColor: theme.colors.borderDefault, bottom: -theme.space[20] },
                ]}
              />
            ) : null}
            <View style={styles.markerSlot}>
              <StrandMarker kind={MARKER_KIND[entry.marker]} />
            </View>
            <Text
              variant="titleRow"
              color={entry.tone === 'danger' ? 'statusDangerText' : 'textPrimary'}
              style={styles.time}
              tabular
            >
              {entry.time}
            </Text>
            <View style={styles.flex}>
              <Text variant="bodyStrong" color={entry.tone === 'danger' ? 'statusDangerText' : 'textPrimary'}>
                {entry.title}
              </Text>
              {entry.caption ? (
                <Text variant="labelCaption" color="textTertiary">
                  {entry.caption}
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
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  markerSlot: { width: MARKER, height: SLOT, justifyContent: 'center' },
  line: { position: 'absolute', left: MARKER / 2 - LINE / 2, top: SLOT / 2, width: LINE },
  time: { minWidth: TIME_COLUMN },
  flex: { flex: 1 },
});
