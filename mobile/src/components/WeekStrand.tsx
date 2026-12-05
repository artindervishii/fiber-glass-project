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
const RING = 2;
/** Day values shrink to fit a narrow column (small screens, large text) rather than truncate. */
const MIN_VALUE_SCALE = 0.75;

/**
 * Day marker on the strand. Each kind has its own shape, and the day's value text says the same thing, so
 * colour never carries the meaning alone:
 * - `recorded`: solid ink dot. `off` / `future`: hollow ring.
 * - `today`: accent ring (a small selection detail). `break`: amber ring.
 * - `leave`: grey diamond. `attention`: red ring with an exclamation mark (an open day).
 */
export function StrandMarker({ kind }: { kind: StrandDayKind }) {
  const { colors } = useTheme();
  const c = MARKER / 2;
  const ringRadius = c - RING / 2;
  switch (kind) {
    case 'recorded':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Circle cx={c} cy={c} r={c} fill={colors.surfaceDefault} />
          <Circle cx={c} cy={c} r={c - RING} fill={colors.textPrimary} />
        </Svg>
      );
    case 'off':
    case 'future':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Circle cx={c} cy={c} r={c} fill={colors.surfaceDefault} />
          <Circle
            cx={c}
            cy={c}
            r={ringRadius - 1}
            stroke={colors.borderStrong}
            strokeWidth={RING / 2 + 0.5}
            fill="none"
          />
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
            r={ringRadius}
            stroke={kind === 'today' ? colors.accentDefault : colors.statusWarning}
            strokeWidth={RING}
            fill="none"
          />
          <Circle
            cx={c}
            cy={c}
            r={RING}
            fill={kind === 'today' ? colors.accentDefault : colors.statusWarning}
          />
        </Svg>
      );
    case 'leave':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Path
            d="M7 1 L13 7 L7 13 L1 7 Z"
            fill={colors.statusNeutral}
            stroke={colors.surfaceDefault}
            strokeWidth={1}
          />
        </Svg>
      );
    case 'attention':
      return (
        <Svg width={MARKER} height={MARKER}>
          <Circle cx={c} cy={c} r={c} fill={colors.surfaceDefault} />
          <Circle cx={c} cy={c} r={ringRadius} stroke={colors.statusDanger} strokeWidth={RING} fill="none" />
          <Path d="M7 4 L7 7.6" stroke={colors.statusDanger} strokeWidth={RING} strokeLinecap="round" />
          <Circle cx={c} cy={10} r={1.1} fill={colors.statusDanger} />
        </Svg>
      );
  }
}

function valueColor(kind: StrandDayKind): ColorName {
  return kind === 'attention' ? 'statusDangerText' : 'textPrimary';
}

/** "This week" card: the week total against its target and the strand of seven day markers. */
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
  const body = (pressed: boolean) => (
    <View
      style={[
        styles.card,
        {
          borderRadius: theme.radius.card,
          borderColor: theme.colors.borderDefault,
          backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault,
          padding: theme.space[16],
          gap: theme.space[12],
        },
      ]}
    >
      {/* On narrow screens or large text the total wraps under the title instead of truncating it. */}
      <View style={[styles.header, { columnGap: theme.space[12], rowGap: theme.space[2] }]}>
        <Text variant="bodyStrong" style={styles.title}>
          {title}
        </Text>
        <View style={[styles.totals, { gap: theme.space[6] }]}>
          <Text variant="numeralRow">{total}</Text>
          <Text variant="labelCaption" color="textSecondary">
            {target}
          </Text>
        </View>
      </View>
      {compact ? null : (
        // The strand reaches into half the card's padding, so the seven columns get a little more room on
        // small screens.
        <View style={[styles.days, { marginHorizontal: -theme.space[8] }]}>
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
              style={[styles.day, { gap: theme.space[4], paddingHorizontal: theme.space[2] }]}
              accessible
              accessibilityLabel={day.accessibilityLabel ?? [day.label, day.value].filter(Boolean).join(', ')}
            >
              <StrandMarker kind={day.kind} />
              <Text variant="labelStrandDay" color="textSecondary">
                {day.label}
              </Text>
              {day.value ? (
                <Text
                  variant="labelStrandValue"
                  color={valueColor(day.kind)}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={MIN_VALUE_SCALE}
                >
                  {day.value}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );

  if (!onPress) return <View testID={testID}>{body(false)}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${total} ${target}`}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, alignSelf: 'stretch' },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  title: { flexGrow: 1 },
  totals: { flexDirection: 'row', alignItems: 'baseline' },
  days: { flexDirection: 'row' },
  track: { position: 'absolute', top: (MARKER - TRACK) / 2, height: TRACK },
  day: { flex: 1, alignItems: 'center' },
});
