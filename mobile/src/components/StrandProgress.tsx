import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/theme';

import { StrandMarker } from './WeekStrand';

export interface StrandProgressProps {
  /** Current amount (e.g. minutes worked or days used). */
  value: number;
  /** Amount for a full strand. */
  target: number;
  accessibilityLabel?: string;
  testID?: string;
}

const HEIGHT = 14;
const TRACK = 4;

/** Progress as a fibre strand: a quiet track, the ink fill (navy; off-white in dark) and a marker at the tip. */
export function StrandProgress({ value, target, accessibilityLabel, testID }: StrandProgressProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const ratio = target > 0 ? Math.min(1, Math.max(0, value / target)) : 0;
  const tip = Math.min(Math.max(ratio * width - HEIGHT / 2, 0), Math.max(width - HEIGHT, 0));

  return (
    <View
      testID={testID}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: target, now: Math.min(value, target) }}
      style={styles.root}
    >
      <View style={[styles.track, { backgroundColor: theme.colors.borderDefault }]} />
      <View style={[styles.track, { width: ratio * width, backgroundColor: theme.colors.actionPrimary }]} />
      {width > 0 ? (
        <View style={[styles.tip, { left: tip }]}>
          <StrandMarker kind="today" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HEIGHT, justifyContent: 'center', alignSelf: 'stretch' },
  track: { position: 'absolute', left: 0, right: 0, height: TRACK, borderRadius: TRACK / 2 },
  tip: { position: 'absolute', top: 0 },
});
