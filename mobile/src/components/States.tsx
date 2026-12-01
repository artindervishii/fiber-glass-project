import { CloudAlert, RefreshCw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme, withWeight } from '@/theme';

import { AppButton, type AppButtonProps } from './AppButton';
import { Card } from './Card';
import { type LucideIcon } from './icons';
import { IconTile } from './IconTile';
import { Spinner } from './Spinner';
import { Text } from './Text';

// ---------------------------------------------------------------- EmptyState

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: Pick<AppButtonProps, 'label' | 'onPress' | 'icon' | 'variant'>;
  /** `screen`: centred on an empty screen (96 px icon); `card`: inside a list area. */
  variant?: 'screen' | 'card';
  testID?: string;
}

/** One icon, one sentence of help and, where it makes sense, the next action. */
export function EmptyState({ icon, title, body, action, variant = 'screen', testID }: EmptyStateProps) {
  const theme = useTheme();
  const screen = variant === 'screen';
  const content = (
    <View style={[styles.centered, { gap: screen ? theme.space[16] : theme.space[12] }]} testID={testID}>
      {/* Card (leave/no-requests): 80 px tile, 17/24 semibold title, FG/Body/Default body. */}
      <IconTile icon={icon} round size={screen ? 96 : 80} iconSize={screen ? 44 : 36} />
      <View style={{ gap: theme.space[8] }}>
        <Text
          variant={screen ? 'headingH2' : 'bodyLarge'}
          style={screen ? undefined : withWeight('bodyLarge', 600)}
          align="center"
          accessibilityRole="header"
        >
          {title}
        </Text>
        {body ? (
          <Text variant="bodyDefault" color="textSecondary" align="center">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <AppButton
          {...action}
          variant={action.variant ?? (screen ? 'secondary' : 'primary')}
          size={screen ? 'default' : 'compact'}
          style={{
            alignSelf: 'stretch',
            marginTop: theme.space[8],
            marginHorizontal: screen ? theme.space[16] : 0,
          }}
        />
      ) : null}
    </View>
  );
  return screen ? content : <Card padding={theme.space[24]}>{content}</Card>;
}

// ---------------------------------------------------------------- FullScreenError

export interface FullScreenErrorProps {
  /** Default: "Something went wrong". */
  title?: string;
  /** What is safe and what to do next. */
  body?: string;
  /** Server reference shown in the caption so support can find the request. */
  reference?: string | null;
  /** Extra caption details ("Server error 500", "12:40"). */
  details?: string[];
  onRetry?: () => void | Promise<unknown>;
  retrying?: boolean;
  secondaryAction?: { label: string; onPress: () => void };
  testID?: string;
}

/** Server error screen (design/screens/error/server-error): icon, title, body, Try again, reference. */
export function FullScreenError({
  title,
  body,
  reference,
  details = [],
  onRetry,
  retrying = false,
  secondaryAction,
  testID,
}: FullScreenErrorProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const caption = [...details, reference ? t('errorScreen.reference', { reference }) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View
      style={[styles.fullScreen, { paddingHorizontal: theme.space[12], gap: theme.space[16] }]}
      testID={testID}
    >
      <IconTile
        icon={CloudAlert}
        round
        size={96}
        iconSize={44}
        background="statusDangerSubtle"
        color="statusDangerText"
      />
      <View style={{ gap: theme.space[8] }}>
        <Text variant="headingH2" align="center" accessibilityRole="header">
          {title ?? t('errorScreen.title')}
        </Text>
        <Text variant="bodyDefault" color="textSecondary" align="center">
          {body ?? t('errorScreen.body')}
        </Text>
      </View>
      <View
        style={[
          styles.actions,
          { gap: theme.space[12], paddingHorizontal: theme.space[20], marginTop: theme.space[8] },
        ]}
      >
        {onRetry ? (
          <AppButton
            label={t('actions.retry')}
            icon={RefreshCw}
            onPress={onRetry}
            loading={retrying}
            testID="error-retry"
          />
        ) : null}
        {secondaryAction ? (
          <AppButton label={secondaryAction.label} variant="secondary" onPress={secondaryAction.onPress} />
        ) : null}
      </View>
      {caption ? (
        <Text variant="labelCaption" color="textTertiary" align="center" selectable>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- LoadingState & Skeleton

const SPINNER_DELAY_MS = 400;

export interface LoadingStateProps {
  /** Says what is happening ("Loading your hours…"). Default: "Loading…". */
  label?: string;
  testID?: string;
}

/** Spinner with a label, shown only when the wait is over 400 ms (board "Loading and skeletons"). */
export function LoadingState({ label, testID }: LoadingStateProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SPINNER_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return <View style={styles.fullScreen} testID={testID} />;
  const text = label ?? t('state.loading');
  return (
    <View
      style={[styles.fullScreen, styles.row, { gap: theme.space[12] }]}
      testID={testID}
      accessibilityLabel={text}
    >
      <Spinner size={28} color={theme.colors.accentDefault} />
      <Text variant="bodyStrong" color="textPrimary">
        {text}
      </Text>
    </View>
  );
}

export interface SkeletonProps {
  width?: DimensionValue;
  height: number;
  /** Default Radius/Chip. */
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Placeholder block that mirrors the final layout; pulses gently unless reduce motion is on. */
export function Skeleton({ width = '100%', height, radius, style }: SkeletonProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(withRepeat(withTiming(0.55, { duration: 800 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [reduceMotion, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius ?? theme.radius.chip,
          backgroundColor: theme.colors.surfaceSunken,
        },
        animated,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center' },
  fullScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
  actions: { alignSelf: 'stretch' },
});
