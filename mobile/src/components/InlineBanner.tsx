import { CircleCheck, CloudOff, Info, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

/**
 * `offline`, `warning`, `danger`, `success`, `info`. `brand` is the earlier name of the offline card on Home
 * and draws the same neutral banner.
 */
export type BannerTone = 'offline' | 'warning' | 'danger' | 'success' | 'info' | 'brand';

export interface InlineBannerProps {
  tone: BannerTone;
  title: string;
  body?: string;
  /** One action at most ("Retry"). */
  action?: { label: string; onPress: () => void };
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const TONES: Record<
  Exclude<BannerTone, 'brand'>,
  { fill: ColorName; icon: LucideIcon; iconColor: ColorName }
> = {
  offline: { fill: 'statusNeutralSubtle', icon: CloudOff, iconColor: 'textSecondary' },
  warning: { fill: 'statusWarningSubtle', icon: RefreshCw, iconColor: 'statusWarningText' },
  danger: { fill: 'statusDangerSubtle', icon: TriangleAlert, iconColor: 'statusDangerText' },
  success: { fill: 'statusSuccessSubtle', icon: CircleCheck, iconColor: 'statusSuccessText' },
  // Information stays neutral: cyan is for focus and small selection details, never a fill.
  info: { fill: 'surfaceSunken', icon: Info, iconColor: 'textSecondary' },
};

/**
 * Persistent state at the top of a screen: a subtle tint, a text-size icon, a title, an optional line and
 * one action at most (underlined text, 48 px touch target).
 */
export function InlineBanner({ tone, title, body, action, icon, style, testID }: InlineBannerProps) {
  const theme = useTheme();
  const spec = TONES[tone === 'brand' ? 'offline' : tone];
  // Centre the icon on the title's first line.
  const iconOffset = (theme.text.titleBanner.style.lineHeight ?? theme.size.iconMd) - theme.size.iconMd;
  return (
    <View
      testID={testID}
      accessibilityRole="summary"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors[spec.fill],
          borderRadius: theme.radius.card,
          paddingVertical: theme.space[12],
          paddingHorizontal: theme.space[16],
          gap: theme.space[12],
        },
        style,
      ]}
    >
      <View style={{ paddingTop: Math.max(0, iconOffset / 2) }}>
        <Icon icon={icon ?? spec.icon} size={theme.size.iconMd} color={theme.colors[spec.iconColor]} />
      </View>
      <View style={[styles.texts, { gap: theme.space[2] }]}>
        <Text variant="titleBanner">{title}</Text>
        {body ? (
          <Text variant="bodySmall" color="textSecondary">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={theme.space[12]}
          style={styles.action}
        >
          <Text variant="titleBanner" style={styles.underline}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'stretch' },
  texts: { flex: 1 },
  action: { justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
