import { ChevronRight } from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme, withAlpha, type ColorName } from '@/theme';

import { brandCardBorder } from './Card';
import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

export type HeroState = 'idle' | 'starting' | 'working' | 'break' | 'completed';

export interface HeroStat {
  label: string;
  value: string;
}

export interface HeroFooter {
  icon: LucideIcon;
  title: string;
  caption?: string;
  /** Inline action after the caption (e.g. "Change" job site). Makes the whole row tappable. */
  actionLabel?: string;
  onPress?: () => void;
}

export interface HeroCardProps {
  state: HeroState;
  /** Status chips row (StatusChip with tone `brand`, or `onWarning` on the break hero). */
  chips?: ReactNode;
  /** Small label above the value ("Working time", "Worked today"). */
  label: string;
  /** Timer (hh:mm:ss) while working or on break, day total (h:mm) otherwise. */
  value: string;
  /** Unit after a day total ("hours"). */
  unit?: string;
  /** Line under the value ("Started 07:12 · Break 0:30 h"). */
  subline?: string;
  /** Start / End / Break values on the completed card. */
  stats?: HeroStat[];
  footer?: HeroFooter;
  accessibilityLabel?: string;
  testID?: string;
}

interface HeroColors {
  fill: ColorName;
  value: ColorName;
  unit: ColorName;
  text: ColorName;
  muted: string;
  divider: string;
  footerIcon: ColorName;
}

/** Text on the orange hero is navy in both themes (handoff 1); secondary lines use navy at 80 %. */
const BREAK_MUTED_ALPHA = 0.8;
const BREAK_DIVIDER_ALPHA = 0.2;

function heroColors(state: HeroState, palette: Record<ColorName, string>): HeroColors {
  if (state === 'break') {
    return {
      fill: 'statusWarning',
      value: 'brandNavy',
      unit: 'brandNavy',
      text: 'brandNavy',
      muted: withAlpha(palette.brandNavy, BREAK_MUTED_ALPHA),
      divider: withAlpha(palette.brandNavy, BREAK_DIVIDER_ALPHA),
      footerIcon: 'brandNavy',
    };
  }
  const idle = state === 'idle' || state === 'starting';
  return {
    fill: 'surfaceBrand',
    value: idle ? 'textOnBrandIdle' : 'textOnBrand',
    unit: idle ? 'textOnBrandIdle' : 'textOnBrandSecondary',
    text: 'textOnBrand',
    muted: palette.textOnBrandMuted,
    divider: palette.overlayOnBrandDivider,
    footerIcon: 'navigationActiveIcon',
  };
}

/** Fibre strands behind the hero (design/assets/strand-hero-card.svg), brighter while the timer runs. */
function HeroStrands({ live, faint }: { live: boolean; faint: boolean }) {
  const theme = useTheme();
  const cyan = theme.colors.brandFiberCyan;
  return (
    <Svg width={350} height={250} style={styles.strands} pointerEvents="none">
      <Path
        d="M 120 260 C 190 226 210 140 280 118 C 350 96 340 62 360 30"
        stroke={cyan}
        strokeOpacity={live ? 0.7 : 0.28}
        strokeWidth={1.5}
        fill="none"
      />
      {live || faint ? (
        <Path
          d="M 150 260 C 215 230 236 150 300 130 C 364 110 350 88 360 64"
          stroke={theme.colors.textOnBrand}
          strokeOpacity={live ? 0.14 : 0.1}
          strokeWidth={1.5}
          fill="none"
        />
      ) : null}
      {live ? <Circle cx={280} cy={118} r={9} fill={cyan} fillOpacity={0.22} /> : null}
      <Circle cx={280} cy={118} r={4} fill={cyan} fillOpacity={live ? 1 : 0.5} />
    </Svg>
  );
}

/** The hero card on Home and on the completed screen (handoff 2 "Hero"). Purely presentational. */
export function HeroCard({
  state,
  chips,
  label,
  value,
  unit,
  subline,
  stats,
  footer,
  accessibilityLabel,
  testID,
}: HeroCardProps) {
  const theme = useTheme();
  const colors = heroColors(state, theme.colors);
  const running = state === 'working' || state === 'break';
  // The orange break hero is outlined in its own fill (as drawn); the navy hero follows the brand card rule.
  const borderColor =
    state === 'break' ? theme.colors.statusWarning : brandCardBorder(theme, state === 'working');
  const valueVariant = running ? 'displayTimer' : 'displayHero';
  const footerBody = footer ? (
    <View style={[styles.footer, { gap: theme.space[12] }]}>
      <Icon icon={footer.icon} size={24} color={theme.colors[colors.footerIcon]} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" color={colors.text} numberOfLines={1}>
          {footer.title}
        </Text>
        {footer.caption || footer.actionLabel ? (
          <Text variant="labelCaption" numberOfLines={2} style={{ color: colors.muted }}>
            {footer.caption}
            {footer.caption && footer.actionLabel ? ' · ' : ''}
            {footer.actionLabel ? (
              <Text variant="labelCaption" color={state === 'break' ? 'brandNavy' : 'brandFiberCyan'}>
                {footer.actionLabel}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </View>
      {footer.onPress && !footer.actionLabel ? (
        <Icon icon={ChevronRight} size={20} color={theme.colors[colors.text]} />
      ) : null}
    </View>
  ) : null;

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.card,
        {
          borderRadius: theme.radius.hero,
          backgroundColor: theme.colors[colors.fill],
          borderColor,
          padding: theme.space[20],
        },
      ]}
    >
      {state !== 'break' ? <HeroStrands live={running} faint={state !== 'completed'} /> : null}
      {chips ? (
        <View style={[styles.chips, { gap: theme.space[8], marginBottom: theme.space[16] }]}>{chips}</View>
      ) : null}
      <Text variant="labelCaption" style={{ color: colors.muted }}>
        {label}
      </Text>
      <View style={styles.valueRow}>
        <Text variant={valueVariant} color={colors.value} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {unit ? (
          <Text
            variant="bodyStrong"
            color={colors.unit}
            style={{ marginLeft: theme.space[12], marginBottom: theme.space[6] }}
          >
            {unit}
          </Text>
        ) : null}
      </View>
      {subline ? (
        <Text
          variant="bodySmall"
          style={{ color: state === 'break' ? colors.muted : theme.colors.textOnBrandSecondary }}
        >
          {subline}
        </Text>
      ) : null}
      {stats && stats.length > 0 ? (
        <Fragment>
          <View
            style={[styles.divider, { backgroundColor: colors.divider, marginVertical: theme.space[16] }]}
          />
          <View style={[styles.stats, { gap: theme.space[16] }]}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.flex}>
                <Text variant="labelCaption" style={{ color: colors.muted }}>
                  {stat.label}
                </Text>
                <Text variant="displayStat" color={colors.text} numberOfLines={1}>
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        </Fragment>
      ) : null}
      {footerBody ? (
        <Fragment>
          <View
            style={[styles.divider, { backgroundColor: colors.divider, marginVertical: theme.space[16] }]}
          />
          {footer?.onPress ? (
            <Pressable
              onPress={footer.onPress}
              accessibilityRole="button"
              accessibilityLabel={[footer.title, footer.caption, footer.actionLabel]
                .filter(Boolean)
                .join(', ')}
              style={{ minHeight: theme.size.touchMinimum, justifyContent: 'center' }}
            >
              {footerBody}
            </Pressable>
          ) : (
            footerBody
          )}
        </Fragment>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', alignSelf: 'stretch', borderWidth: 1 },
  strands: { position: 'absolute', top: 1, right: -36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end' },
  divider: { height: StyleSheet.hairlineWidth * 2, alignSelf: 'stretch' },
  stats: { flexDirection: 'row' },
  footer: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
