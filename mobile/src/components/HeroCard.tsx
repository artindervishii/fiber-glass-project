import { ChevronRight } from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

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
  /** Status chips row (StatusChip: the state carries its tone, e.g. warning on break). */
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

/**
 * The hero card on Home and on the completed screen. A calm card surface with a 1 px outline in every state:
 * the status chip carries the state's colour, the timer is tabular so it never shifts while it ticks, and
 * the value is sized to inform rather than dominate. Purely presentational.
 */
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
  const running = state === 'working' || state === 'break';
  const idle = state === 'idle' || state === 'starting';
  const valueVariant = running ? 'displayTimer' : 'displayHero';
  const divider = (
    <View
      style={[
        styles.divider,
        { backgroundColor: theme.colors.borderDefault, marginVertical: theme.space[16] },
      ]}
    />
  );
  const footerBody = footer ? (
    <View style={[styles.footer, { gap: theme.space[12] }]}>
      <Icon icon={footer.icon} size={theme.size.iconMd} color={theme.colors.textSecondary} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {footer.title}
        </Text>
        {footer.caption || footer.actionLabel ? (
          <Text variant="labelCaption" color="textSecondary" numberOfLines={2}>
            {footer.caption}
            {footer.caption && footer.actionLabel ? ' · ' : ''}
            {footer.actionLabel ? (
              <Text variant="labelSection" color="textPrimary" style={styles.underline}>
                {footer.actionLabel}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </View>
      {footer.onPress && !footer.actionLabel ? (
        <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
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
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.surfaceDefault,
          borderColor: theme.colors.borderDefault,
          padding: theme.space[20],
        },
      ]}
    >
      {chips ? (
        <View style={[styles.chips, { gap: theme.space[8], marginBottom: theme.space[16] }]}>{chips}</View>
      ) : null}
      <Text variant="labelSection" color="textSecondary">
        {label}
      </Text>
      <View style={[styles.valueRow, { gap: theme.space[8] }]}>
        <Text
          variant={valueVariant}
          color={idle ? 'textSecondary' : 'textPrimary'}
          numberOfLines={1}
          adjustsFontSizeToFit
          testID={testID ? `${testID}-value` : undefined}
        >
          {value}
        </Text>
        {unit ? (
          <Text variant="bodyMedium" color="textSecondary" style={{ marginBottom: theme.space[6] }}>
            {unit}
          </Text>
        ) : null}
      </View>
      {subline ? (
        <Text variant="bodySmall" color="textSecondary">
          {subline}
        </Text>
      ) : null}
      {stats && stats.length > 0 ? (
        <Fragment>
          {divider}
          <View style={[styles.stats, { gap: theme.space[16] }]}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.flex}>
                <Text variant="labelCaption" color="textSecondary">
                  {stat.label}
                </Text>
                <Text variant="displayStat" numberOfLines={1}>
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        </Fragment>
      ) : null}
      {footerBody ? (
        <Fragment>
          {divider}
          {footer?.onPress ? (
            <Pressable
              onPress={footer.onPress}
              accessibilityRole="button"
              accessibilityLabel={[footer.title, footer.caption, footer.actionLabel]
                .filter(Boolean)
                .join(', ')}
              style={({ pressed }) => ({
                minHeight: theme.size.touchMinimum,
                justifyContent: 'center',
                opacity: pressed ? PRESSED_OPACITY : 1,
              })}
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

const PRESSED_OPACITY = 0.6;

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderWidth: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end' },
  divider: { height: 1, alignSelf: 'stretch' },
  stats: { flexDirection: 'row' },
  footer: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  underline: { textDecorationLine: 'underline' },
});
