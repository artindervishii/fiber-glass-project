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

import { useTheme } from '@/theme';

import { AppButton, type AppButtonProps } from './AppButton';
import { Card } from './Card';
import { Icon, type LucideIcon } from './icons';
import { Spinner } from './Spinner';
import { Text } from './Text';

// ---------------------------------------------------------------- EmptyState

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: Pick<AppButtonProps, 'label' | 'onPress' | 'icon' | 'variant'>;
  /** `screen`: centred on an empty screen; `card`: inside a list area, in a card. */
  variant?: 'screen' | 'card';
  testID?: string;
}

/** A small icon, one sentence of help and, where it makes sense, one action. No illustration. */
export function EmptyState({ icon, title, body, action, variant = 'screen', testID }: EmptyStateProps) {
  const theme = useTheme();
  const screen = variant === 'screen';
  const content = (
    <View style={[styles.centered, { gap: theme.space[12] }]} testID={testID}>
      <Icon icon={icon} size={theme.size.icon} color={theme.colors.textSecondary} />
      <View style={{ gap: theme.space[4] }}>
        <Text variant={screen ? 'headingH2' : 'bodyStrong'} align="center" accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text variant={screen ? 'bodyDefault' : 'bodySmall'} color="textSecondary" align="center">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <AppButton
          {...action}
          variant={action.variant ?? 'secondary'}
          fullWidth={false}
          style={[styles.selfCentered, { marginTop: theme.space[4] }]}
        />
      ) : null}
    </View>
  );
  return screen ? (
    <View style={{ paddingHorizontal: theme.size.screenMargin }}>{content}</View>
  ) : (
    <Card padding={theme.space[24]}>{content}</Card>
  );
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

/** Error screen: a small icon, the title, what to do next, Try again, and the reference for support. */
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
      style={[styles.fullScreen, { paddingHorizontal: theme.size.screenMargin, gap: theme.space[12] }]}
      testID={testID}
    >
      <Icon icon={CloudAlert} size={theme.size.icon} color={theme.colors.statusDangerText} />
      <View style={{ gap: theme.space[4] }}>
        <Text variant="headingH2" align="center" accessibilityRole="header">
          {title ?? t('errorScreen.title')}
        </Text>
        <Text variant="bodyDefault" color="textSecondary" align="center">
          {body ?? t('errorScreen.body')}
        </Text>
      </View>
      <View style={[styles.centered, { gap: theme.space[8], marginTop: theme.space[4] }]}>
        {onRetry ? (
          <AppButton
            label={t('actions.retry')}
            icon={RefreshCw}
            onPress={onRetry}
            loading={retrying}
            fullWidth={false}
            testID="error-retry"
          />
        ) : null}
        {secondaryAction ? (
          <AppButton
            label={secondaryAction.label}
            variant="ghost"
            fullWidth={false}
            onPress={secondaryAction.onPress}
            style={styles.selfCentered}
          />
        ) : null}
      </View>
      {caption ? (
        <Text variant="labelCaption" color="textSecondary" align="center" selectable>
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
      <Spinner size={theme.size.icon} color={theme.colors.textSecondary} />
      <Text variant="bodyDefault" color="textSecondary">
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
          backgroundColor: theme.colors.actionSecondary,
        },
        animated,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center' },
  selfCentered: { alignSelf: 'center' },
  fullScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
});
