import { CircleCheck, CloudOff, Info, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

/**
 * - `offline`, `warning`, `danger`, `success`, `info`: the banners on board "Toasts and banners";
 * - `brand`: the navy offline card on Home (design/screens/offline-sync/no-internet).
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
  BannerTone,
  {
    fill: ColorName;
    icon: LucideIcon;
    iconColor: ColorName;
    title: ColorName;
    body: ColorName;
    action: ColorName;
  }
> = {
  offline: {
    fill: 'statusNeutralSubtle',
    icon: CloudOff,
    iconColor: 'textSecondary',
    title: 'textPrimary',
    body: 'textSecondary',
    action: 'textAccent',
  },
  warning: {
    fill: 'statusWarningSubtle',
    icon: RefreshCw,
    iconColor: 'statusWarningText',
    title: 'textPrimary',
    body: 'textSecondary',
    action: 'statusWarningText',
  },
  danger: {
    fill: 'statusDangerSubtle',
    icon: TriangleAlert,
    iconColor: 'statusDangerText',
    title: 'textPrimary',
    body: 'textSecondary',
    action: 'statusDangerText',
  },
  success: {
    fill: 'statusSuccessSubtle',
    icon: CircleCheck,
    iconColor: 'statusSuccessText',
    title: 'textPrimary',
    body: 'textSecondary',
    action: 'statusSuccessText',
  },
  info: {
    fill: 'accentSubtle',
    icon: Info,
    iconColor: 'textAccent',
    title: 'textPrimary',
    body: 'textSecondary',
    action: 'textAccent',
  },
  brand: {
    fill: 'surfaceBrand',
    icon: CloudOff,
    iconColor: 'brandSafetyOrange',
    title: 'textOnBrand',
    body: 'textOnBrand',
    action: 'navigationActiveIcon',
  },
};

/** Persistent state at the top of a screen, with one action at most. */
export function InlineBanner({ tone, title, body, action, icon, style, testID }: InlineBannerProps) {
  const theme = useTheme();
  const spec = TONES[tone];
  return (
    <View
      testID={testID}
      accessibilityRole="summary"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors[spec.fill],
          borderRadius: theme.radius.control,
          paddingVertical: theme.space[12],
          paddingHorizontal: theme.space[12] + theme.space[2],
          gap: theme.space[12],
        },
        style,
      ]}
    >
      <Icon icon={icon ?? spec.icon} size={theme.size.icon} color={theme.colors[spec.iconColor]} />
      <View style={styles.texts}>
        <Text variant="titleBanner" color={spec.title}>
          {title}
        </Text>
        {body ? (
          <Text variant="bodySmall" color={spec.body}>
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={12}
          style={{ minHeight: theme.size.icon, justifyContent: 'center' }}
        >
          <Text variant="titleBanner" color={spec.action}>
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
});
