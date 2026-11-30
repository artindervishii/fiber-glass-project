import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme, type ColorName, type Theme } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { Spinner } from './Spinner';
import { Text } from './Text';

export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'success-hero'
  | 'break-hero'
  | 'destructive'
  | 'destructive-outline'
  | 'destructive-tonal'
  | 'text'
  | 'destructive-text';

export type AppButtonSize = 'hero' | 'default' | 'compact';

export interface AppButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void | Promise<unknown>;
  variant?: AppButtonVariant;
  /** Hero variants default to `hero`, everything else to `default`. */
  size?: AppButtonSize;
  icon?: LucideIcon;
  /** Filled glyph (play and stop only). */
  iconFilled?: boolean;
  disabled?: boolean;
  /** Shows a spinner instead of the icon and blocks further taps. */
  loading?: boolean;
  /** Label while loading ("Signing in…"); defaults to `label`. */
  loadingLabel?: string;
  /** Width fills the column by default; `false` hugs the content. */
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

interface VariantColors {
  fill: ColorName | null;
  pressed: ColorName | null;
  label: ColorName;
  border: ColorName | null;
}

const VARIANTS: Record<AppButtonVariant, VariantColors> = {
  primary: { fill: 'actionPrimary', pressed: 'actionPrimaryPressed', label: 'actionOnPrimary', border: null },
  secondary: {
    fill: 'surfaceDefault',
    pressed: 'surfacePressed',
    label: 'textPrimary',
    border: 'borderStrong',
  },
  'success-hero': {
    fill: 'statusSuccess',
    pressed: 'statusSuccessPressed',
    label: 'statusOnSuccess',
    border: null,
  },
  // Label on orange is Brand/Navy in both modes (handoff 1).
  'break-hero': { fill: 'statusWarning', pressed: 'statusWarningPressed', label: 'brandNavy', border: null },
  destructive: { fill: 'statusDanger', pressed: 'statusDangerPressed', label: 'textOnBrand', border: null },
  'destructive-outline': {
    fill: 'surfaceDefault',
    pressed: 'statusDangerSubtle',
    label: 'statusDangerText',
    border: 'statusDangerText',
  },
  'destructive-tonal': {
    fill: 'statusDangerSubtle',
    pressed: 'statusDangerSubtlePressed',
    label: 'statusDangerText',
    border: null,
  },
  text: { fill: null, pressed: 'accentSubtle', label: 'textAccent', border: null },
  // "Remove" next to "Try again" on a failed upload (design/screens/leave/upload-failed).
  'destructive-text': { fill: null, pressed: 'statusDangerSubtle', label: 'statusDangerText', border: null },
};

const OUTLINE_WIDTH = 1.5;
const FOCUS_RING = 2;

function sizeSpec(theme: Theme, size: AppButtonSize) {
  switch (size) {
    case 'hero':
      return {
        height: theme.size.buttonHero,
        radius: theme.radius.card,
        text: 'labelButtonHero',
        icon: 24,
        gap: theme.space[12],
        padding: theme.space[20],
      } as const;
    case 'compact':
      // Compact buttons sit two to a row (upload: 6–12 px drawn side padding).
      return {
        height: theme.size.touchMinimum,
        radius: theme.radius.control,
        text: 'labelButtonCompact',
        icon: 20,
        gap: theme.space[8],
        padding: theme.space[8],
      } as const;
    default:
      return {
        height: theme.size.button,
        radius: theme.radius.control,
        text: 'labelButton',
        icon: 24,
        gap: theme.space[8],
        padding: theme.space[20],
      } as const;
  }
}

/**
 * The single button of the design system (handoff 2): its variants, three sizes, pressed / disabled /
 * loading / focus states. Pressed changes the fill only; a light haptic confirms the tap.
 */
export function AppButton({
  label,
  onPress,
  variant = 'primary',
  size,
  icon,
  iconFilled,
  disabled = false,
  loading = false,
  loadingLabel,
  fullWidth = true,
  accessibilityHint,
  testID,
  style,
}: AppButtonProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const busy = useRef(false);
  const resolvedSize = size ?? (variant === 'success-hero' || variant === 'break-hero' ? 'hero' : 'default');
  const spec = sizeSpec(theme, resolvedSize);
  const colors = VARIANTS[variant];
  const isSolid = colors.fill !== null && colors.border === null;
  const blocked = disabled || loading;

  const labelColor: ColorName = disabled ? 'textDisabled' : colors.label;

  const handlePress = (event: GestureResponderEvent) => {
    if (blocked || busy.current || !onPress) return;
    haptics.light();
    const result = onPress(event);
    if (result instanceof Promise) {
      // Guards double taps while an async handler runs, even before `loading` re-renders.
      busy.current = true;
      result.then(
        () => {
          busy.current = false;
        },
        (error: unknown) => {
          busy.current = false;
          // Handlers are expected to handle their own errors; surface anything that slipped through.
          console.error('Unhandled error in button handler', error);
        },
      );
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={blocked}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={loading ? (loadingLabel ?? label) : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: blocked, busy: loading }}
      testID={testID}
      style={[fullWidth ? styles.fullWidth : styles.hug, style]}
    >
      {({ pressed }) => {
        let backgroundColor: string | undefined;
        let borderColor: string | undefined;
        if (disabled) {
          backgroundColor = isSolid
            ? theme.colors.actionDisabled
            : colors.fill
              ? theme.colors[colors.fill]
              : undefined;
          borderColor = colors.border ? theme.colors.borderDefault : undefined;
        } else {
          const fill = pressed && !loading ? colors.pressed : colors.fill;
          backgroundColor = fill ? theme.colors[fill] : undefined;
          borderColor = colors.border ? theme.colors[colors.border] : undefined;
        }
        return (
          <View
            style={[
              styles.body,
              {
                minHeight: spec.height,
                minWidth: theme.size.touchMinimum,
                borderRadius: spec.radius,
                paddingHorizontal: spec.padding,
                gap: spec.gap,
                backgroundColor,
                borderColor,
                borderWidth: borderColor ? OUTLINE_WIDTH : 0,
              },
            ]}
          >
            {loading ? (
              <Spinner size={spec.icon} color={theme.colors[labelColor]} />
            ) : icon ? (
              <Icon icon={icon} filled={iconFilled} size={spec.icon} color={theme.colors[labelColor]} />
            ) : null}
            <Text variant={spec.text} color={labelColor} numberOfLines={1} style={styles.label}>
              {loading ? (loadingLabel ?? label) : label}
            </Text>
            {focused ? (
              <View
                pointerEvents="none"
                style={[
                  styles.focusRing,
                  { borderColor: theme.colors.borderFocus, borderRadius: spec.radius + FOCUS_RING * 2 },
                ]}
              />
            ) : null}
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fullWidth: { alignSelf: 'stretch' },
  hug: { alignSelf: 'flex-start' },
  body: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1 },
  focusRing: {
    position: 'absolute',
    top: -FOCUS_RING * 2,
    left: -FOCUS_RING * 2,
    right: -FOCUS_RING * 2,
    bottom: -FOCUS_RING * 2,
    borderWidth: FOCUS_RING,
  },
});
