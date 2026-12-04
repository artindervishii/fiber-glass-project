import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme, type ColorName, type Theme } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { Spinner } from './Spinner';
import { Text } from './Text';

/**
 * - `primary`: navy (off-white with navy text in dark mode). One per screen or dialog.
 * - `secondary`: tonal fill.
 * - `outline`: 1 px control border.
 * - `ghost`: text only, tonal when pressed.
 * - `destructive`: solid red, only in the confirming step (dialog, sheet).
 * - `destructive-outline`, `destructive-text`: red outline / red text for the first step.
 * - `icon-only`: a 48 × 48 (56 in `hero`) ghost button showing `icon`; `label` is its accessible name.
 *
 * Earlier names still work, all used by the attendance actions on Home: `success-hero` and `break-hero` draw
 * `primary` and `destructive-tonal` draws `destructive-outline`, each at hero size; `text` draws `ghost`.
 */
export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'destructive-outline'
  | 'destructive-text'
  | 'icon-only'
  | 'success-hero'
  | 'break-hero'
  | 'destructive-tonal'
  | 'text';

/** `hero`: 56 px (Start, Stop, Break, Resume). `default`: 48 px. `compact`: 48 px with tight padding (two in a row). */
export type AppButtonSize = 'hero' | 'default' | 'compact';

export interface AppButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void | Promise<unknown>;
  variant?: AppButtonVariant;
  /** `success-hero`, `break-hero` and `destructive-tonal` default to `hero`, everything else to `default`. */
  size?: AppButtonSize;
  icon?: LucideIcon;
  /** Filled glyph (play and stop only). */
  iconFilled?: boolean;
  disabled?: boolean;
  /** Shows a spinner instead of the icon and blocks further taps. The button keeps its size. */
  loading?: boolean;
  /** Label while loading ("Signing in…"); defaults to `label`. */
  loadingLabel?: string;
  /** Width fills the column by default; `false` hugs the label. */
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

type Look =
  'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'destructive-outline' | 'destructive-text';

interface LookColors {
  fill: ColorName | null;
  pressed: ColorName;
  label: ColorName;
  border: ColorName | null;
}

const LOOKS: Record<Look, LookColors> = {
  primary: { fill: 'actionPrimary', pressed: 'actionPrimaryPressed', label: 'actionOnPrimary', border: null },
  secondary: {
    fill: 'actionSecondary',
    pressed: 'actionSecondaryPressed',
    label: 'textPrimary',
    border: null,
  },
  outline: { fill: null, pressed: 'surfacePressed', label: 'textPrimary', border: 'borderStrong' },
  ghost: { fill: null, pressed: 'actionSecondary', label: 'textPrimary', border: null },
  destructive: {
    fill: 'statusDanger',
    pressed: 'statusDangerPressed',
    label: 'statusOnDanger',
    border: null,
  },
  'destructive-outline': {
    fill: null,
    pressed: 'statusDangerSubtle',
    label: 'statusDangerText',
    border: 'statusDanger',
  },
  'destructive-text': { fill: null, pressed: 'statusDangerSubtle', label: 'statusDangerText', border: null },
};

function lookFor(variant: AppButtonVariant): Look {
  switch (variant) {
    case 'success-hero':
    case 'break-hero':
      return 'primary';
    case 'destructive-tonal':
      return 'destructive-outline';
    case 'text':
    case 'icon-only':
      return 'ghost';
    default:
      return variant;
  }
}

const HERO_ALIASES: ReadonlySet<AppButtonVariant> = new Set([
  'success-hero',
  'break-hero',
  'destructive-tonal',
]);

const BORDER = 1;
const FOCUS_RING = 2;

function sizeSpec(theme: Theme, size: AppButtonSize) {
  switch (size) {
    case 'hero':
      return {
        height: theme.size.buttonHero,
        text: 'labelButtonHero',
        icon: theme.size.iconMd,
        gap: theme.space[12],
        padding: theme.space[24],
      } as const;
    case 'compact':
      return {
        height: theme.size.button,
        text: 'labelButtonCompact',
        icon: theme.size.iconSm,
        gap: theme.space[8],
        padding: theme.space[12],
      } as const;
    default:
      return {
        height: theme.size.button,
        text: 'labelButton',
        icon: theme.size.iconMd,
        gap: theme.space[8],
        padding: theme.space[20],
      } as const;
  }
}

/**
 * The button of the design system: variants, three sizes, pressed / disabled / loading / focus states.
 * Pressed changes the fill only; a light haptic confirms the tap. Loading swaps the icon for a spinner and
 * never changes the button's size.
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
  const [restWidth, setRestWidth] = useState<number | null>(null);
  const busy = useRef(false);
  const resolvedSize = size ?? (HERO_ALIASES.has(variant) ? 'hero' : 'default');
  const spec = sizeSpec(theme, resolvedSize);
  const iconOnly = variant === 'icon-only';
  const colors = LOOKS[lookFor(variant)];
  const blocked = disabled || loading;
  const hug = !fullWidth || iconOnly;
  // Text-only buttons have no edge to keep, so a long label (German at a large font size) wraps onto a second
  // line instead of losing its last word; filled and outlined buttons keep their fixed height.
  const wraps = !iconOnly && colors.fill === null && colors.border === null;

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

  // A hugging button remembers its width at rest so a spinner or a loading label cannot resize it.
  const onLayout =
    hug && !loading ? (event: LayoutChangeEvent) => setRestWidth(event.nativeEvent.layout.width) : undefined;

  return (
    <Pressable
      onPress={handlePress}
      onLayout={onLayout}
      disabled={blocked}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={loading ? (loadingLabel ?? label) : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: blocked, busy: loading }}
      testID={testID}
      style={[
        hug ? styles.hug : styles.fullWidth,
        hug && loading && restWidth !== null ? { width: restWidth } : null,
        style,
      ]}
    >
      {({ pressed }) => {
        let backgroundColor: string | undefined;
        let borderColor: string | undefined;
        if (disabled) {
          backgroundColor = colors.fill ? theme.colors.actionDisabled : undefined;
          borderColor = colors.border ? theme.colors.borderDefault : undefined;
        } else {
          const fill = pressed && !loading ? colors.pressed : colors.fill;
          backgroundColor = fill ? theme.colors[fill] : undefined;
          borderColor = colors.border ? theme.colors[colors.border] : undefined;
        }
        const glyph = loading ? (
          <Spinner size={spec.icon} color={theme.colors[labelColor]} />
        ) : icon ? (
          <Icon
            icon={icon}
            filled={iconFilled}
            size={iconOnly ? theme.size.icon : spec.icon}
            color={theme.colors[labelColor]}
          />
        ) : null;
        return (
          <View
            style={[
              styles.body,
              {
                ...(wraps
                  ? { minHeight: spec.height, paddingVertical: theme.space[8] }
                  : { height: spec.height }),
                minWidth: spec.height,
                borderRadius: theme.radius.control,
                paddingHorizontal: iconOnly ? 0 : spec.padding,
                gap: spec.gap,
                backgroundColor,
                borderColor,
                borderWidth: borderColor ? BORDER : 0,
              },
              iconOnly ? { width: spec.height } : null,
            ]}
          >
            {glyph}
            {iconOnly ? null : (
              <Text
                variant={spec.text}
                color={labelColor}
                numberOfLines={wraps ? 2 : 1}
                align={wraps ? 'center' : undefined}
                style={styles.label}
              >
                {loading ? (loadingLabel ?? label) : label}
              </Text>
            )}
            {focused ? (
              <View
                pointerEvents="none"
                style={[
                  styles.focusRing,
                  {
                    borderColor: theme.colors.borderFocus,
                    borderRadius: theme.radius.control + FOCUS_RING * 2,
                  },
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
