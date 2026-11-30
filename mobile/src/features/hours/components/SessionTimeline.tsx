import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Card, Text } from '@/components';
import { useTheme } from '@/theme';

import type { TimelineEntry, TimelineMarker } from '../timeline';

const MARKER = 14;
const RING = 2.5;
const LINE = 2;
const TIME_COLUMN = 48;
/** Height of the first text line, so the marker centres on it. */
const SLOT = 22;

function Marker({ marker }: { marker: TimelineMarker }) {
  const { colors } = useTheme();
  if (marker === 'missing') {
    return (
      <Svg width={MARKER} height={MARKER}>
        <Path d="M7 1 L14 13 L0 13 Z" fill={colors.statusDanger} />
      </Svg>
    );
  }
  const hollow = marker === 'break' || marker === 'running';
  return (
    <View
      style={[
        styles.marker,
        hollow
          ? {
              backgroundColor: colors.surfaceDefault,
              borderColor: marker === 'break' ? colors.statusWarning : colors.accentDefault,
              borderWidth: RING,
            }
          : // Text/Primary as drawn: navy in light mode, light in dark mode (dark/day-details).
            { backgroundColor: colors.textPrimary, borderColor: colors.surfaceDefault, borderWidth: LINE },
      ]}
    />
  );
}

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
              <Marker marker={entry.marker} />
            </View>
            <Text
              variant="titleRow"
              color={entry.tone === 'danger' ? 'statusDangerText' : 'textPrimary'}
              style={styles.time}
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
  marker: { width: MARKER, height: MARKER, borderRadius: MARKER / 2 },
  line: { position: 'absolute', left: MARKER / 2 - LINE / 2, top: SLOT / 2, width: LINE },
  time: { width: TIME_COLUMN },
  flex: { flex: 1 },
});
