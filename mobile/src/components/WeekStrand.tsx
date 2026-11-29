import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme, type ColorName } from '@/theme';

import { Text } from './Text';

/** Marker per day (design/assets/strand-marker-*.svg). */
export type StrandDayKind = 'recorded' | 'today' | 'break' | 'leave' | 'attention' | 'off' | 'future';

export interface WeekStrandDay {
  /** Stable key, e.g. the ISO date. */
  key: string;
  /** Two-letter weekday ("Mo"). */
  label: string;
  kind: StrandDayKind;
  /** Value under the day ("8:27", "Leave", "Open", "Today"); omitted for future days. */
  value?: string;
  /** Spoken description for screen readers (e.g. "Monday, 8 hours 27 minutes"). */
  accessibilityLabel?: string;
}

export interface WeekStrandProps {
  /** "This week". */
  title: string;
  /** Week total ("25:19"). */
  total: string;
  /** Target text ("of 40:00 h"). */
  target: string;
  days: WeekStrandDay[];
  /** Small screens while working: header line only (handoff 3). */
  compact?: boolean;
  onPress?: () => void;
  testID?: string;
}

const MARKER = 14;
const TRACK = 2;

export function StrandMarker({ kind }: { kind: StrandDayKind }) {
  const { colors } = useTheme();
  const c = MARKER / 2;
  switch (kind) {
    case 'recorded':
    case 'off':
    case 'future':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Circle cx={c} cy={c} r={c} fill={kind === 'recorded' ? colors.textPrimary : colors.borderStrong} />
          <Circle cx={c} cy={c} r={c - 1} stroke={colors.surfaceDefault} strokeWidth={2} fill="none" />
        </Svg>
      );
    case 'today':
    case 'break':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Circle cx={c} cy={c} r={c} fill={colors.surfaceDefault} />
          <Circle
            cx={c}
            cy={c}
            r={c - 1.5}
            stroke={kind === 'today' ? colors.accentDefault : colors.statusWarning}
            strokeWidth={3}
            fill="none"
          />
        </Svg>
      );
    case 'leave':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Path d="M7 0 L14 7 L7 14 L0 7 Z" fill={colors.accentDefault} />
        </Svg>
      );
    case 'attention':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Path d="M7 1 L14 13 L0 13 Z" fill={colors.statusDanger} />
        </Svg>
      );
  }
}

function valueColor(kind: StrandDayKind): ColorName {
  return kind === 'attention' ? 'statusDangerText' : 'textPrimary';
}

/** "This week" card with the fibre strand of seven day markers (handoff 2 "Strand / Week"). */
export function WeekStrand({
  title,
  total,
  target,
  days,
  compact = false,
  onPress,
  testID,
}: WeekStrandProps) {
  const theme = useTheme();
  const body = (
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
      <View style={[styles.header, { gap: theme.space[6] }]}>
        <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="numeralRow">{total}</Text>
        <Text variant="labelCaption" color="textTertiary">
          {target}
        </Text>
      </View>
      {compact ? null : (
        <View style={styles.days}>
          <View
            style={[
              styles.track,
              {
                backgroundColor: theme.colors.borderDefault,
                left: `${100 / (days.length * 2)}%`,
                right: `${100 / (days.length * 2)}%`,
              },
            ]}
          />
          {days.map((day) => (
            <View
              key={day.key}
              style={[styles.day, { gap: theme.space[4] }]}
              accessible
              accessibilityLabel={day.accessibilityLabel ?? [day.label, day.value].filter(Boolean).join(', ')}
            >
              <StrandMarker kind={day.kind} />
              <Text variant="labelStrandDay" color="textTertiary">
                {day.label}
              </Text>
              {day.value ? (
                <Text variant="labelStrandValue" color={valueColor(day.kind)} numberOfLines={1}>
                  {day.value}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );

  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${total} ${target}`}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, alignSelf: 'stretch' },
  header: { flexDirection: 'row', alignItems: 'baseline' },
  flex: { flex: 1 },
  days: { flexDirection: 'row' },
  track: { position: 'absolute', top: (MARKER - TRACK) / 2, height: TRACK },
  day: { flex: 1, alignItems: 'center' },
});
