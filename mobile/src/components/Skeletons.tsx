import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type DimensionValue,
  type ImageProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { motion, useTheme, type TextVariant } from '@/theme';

import { Card } from './Card';
import { ListGroup } from './ListGroup';

/**
 * Placeholders shaped like the content that will appear: tonal blocks from the theme (no shimmer, no
 * gradient) with a gentle opacity pulse that stops with reduce motion. They stay invisible for the first
 * moments of a load, so a fast answer replaces them without a flash, and screen readers skip them: the
 * surrounding `SkeletonGroup` says "Loading…" once instead.
 */

/** How long skeletons stay invisible: a load that is quicker never shows them. */
export const SKELETON_DELAY_MS = 300;
const PULSE_LOW = 0.55;
const PULSE_MS = 800;
/** A text bar is about as tall as the role's capital letters, centred in its line. */
const TEXT_BAR_RATIO = 0.75;
const CHIP_WIDTH = 96;

/** Shared opacity of every block in a group, so they appear and pulse together. */
const PulseContext = createContext<SharedValue<number> | null>(null);
/** True inside a sunken (tonal) card: blocks take a stronger fill to stay visible on it. */
const SunkenContext = createContext(false);

/** Shows the blocks after the delay, then pulses (or just shows them with reduce motion). */
function usePulse(opacity: SharedValue<number>, enabled: boolean) {
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => {
      opacity.set(
        reduceMotion
          ? 1
          : withSequence(
              withTiming(1, { duration: motion.standard }),
              withRepeat(withTiming(PULSE_LOW, { duration: PULSE_MS }), -1, true),
            ),
      );
    }, SKELETON_DELAY_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(opacity);
    };
  }, [enabled, reduceMotion, opacity]);
}

/** Text grows with the system font size up to the role's cap; skeleton lines grow the same way. */
function useTextScale(variant: TextVariant): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return Math.min(fontScale || 1, theme.text[variant].maxFontSizeMultiplier);
}

// ---------------------------------------------------------------- Skeleton

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  /** Default Radius/Chip. */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** A tonal placeholder block, the base of every skeleton. */
export function Skeleton({ width = '100%', height, radius, style, testID }: SkeletonProps) {
  const theme = useTheme();
  const group = useContext(PulseContext);
  const sunken = useContext(SunkenContext);
  const own = useSharedValue(0);
  usePulse(own, group === null);
  const opacity = group ?? own;
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius ?? theme.radius.chip,
          backgroundColor: sunken ? theme.colors.actionSecondaryPressed : theme.colors.actionSecondary,
        },
        animated,
        style,
      ]}
    />
  );
}

// ---------------------------------------------------------------- SkeletonGroup

export interface SkeletonGroupProps {
  children: ReactNode;
  /**
   * Says "Loading…" to screen readers once the skeleton shows. A screen announces once: a second group on
   * the same screen passes `false`.
   */
  announce?: boolean;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Wraps a screen's (or a section's) skeleton: one element for screen readers, read as "Loading…", and one
 * shared pulse for every block inside.
 */
export function SkeletonGroup({ children, announce = true, gap, style, testID }: SkeletonGroupProps) {
  const { t } = useTranslation('common');
  const label = t('state.loading');
  const opacity = useSharedValue(0);
  usePulse(opacity, true);
  useEffect(() => {
    if (!announce) return;
    const timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(label), SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, [announce, label]);
  return (
    <PulseContext.Provider value={opacity}>
      <View
        accessible
        accessibilityLabel={label}
        accessibilityState={{ busy: true }}
        style={[gap !== undefined ? { gap } : null, style]}
        testID={testID}
      >
        {children}
      </View>
    </PulseContext.Provider>
  );
}

// ---------------------------------------------------------------- Text, chip, icon

export interface SkeletonTextProps {
  /** The text role it stands in for: the line has that role's height. Default `bodyDefault`. */
  variant?: TextVariant;
  /** Width of the bar on the last line (earlier lines are full). Default 100 %. */
  width?: DimensionValue;
  lines?: number;
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Lines of text: each takes the role's line height (font scaling included), with a bar inside. */
export function SkeletonText({
  variant = 'bodyDefault',
  width = '100%',
  lines = 1,
  align = 'left',
  style,
  testID,
}: SkeletonTextProps) {
  const theme = useTheme();
  const scale = useTextScale(variant);
  const role = theme.text[variant].style;
  const lineHeight = (role.lineHeight ?? 0) * scale;
  const bar = Math.round((role.fontSize ?? 0) * TEXT_BAR_RATIO * scale);
  const alignItems = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  return (
    <View style={style} testID={testID}>
      {Array.from({ length: lines }, (_, index) => (
        <View key={index} style={[styles.line, { height: lineHeight, alignItems }]}>
          <Skeleton width={index === lines - 1 ? width : '100%'} height={bar} />
        </View>
      ))}
    </View>
  );
}

/** A status chip's place (StatusChip: 24 px, or taller with large text). */
export function SkeletonChip({
  width = CHIP_WIDTH,
  style,
}: {
  width?: DimensionValue;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const scale = useTextScale('labelSection');
  const height = Math.max(theme.size.statusChip, (theme.text.labelSection.style.lineHeight ?? 0) * scale);
  return <Skeleton width={width} height={height} radius={theme.radius.chip} style={[styles.start, style]} />;
}

/** An icon's place in a row, so the text beside it starts where it will. Default Icon/Md. */
export function SkeletonIcon({ size }: { size?: number }) {
  const theme = useTheme();
  const side = size ?? theme.size.iconMd;
  return <Skeleton width={side} height={side} radius={theme.radius.chip} />;
}

// ---------------------------------------------------------------- Row, list group, card, stat

export interface SkeletonRowProps {
  /** The stacked lines (SkeletonText, SkeletonChip…). */
  children: ReactNode;
  /** Before the lines, e.g. a SkeletonIcon or a day column. */
  leading?: ReactNode;
  /** After the lines, e.g. a SkeletonChip or a value. */
  trailing?: ReactNode;
  /** Keeps the place of a trailing chevron, so the lines are as wide as the real row's. */
  chevron?: boolean;
  /** The real row's vertical padding. Default 12. */
  paddingVertical?: number;
  /** Space between the stacked lines. Default 0. */
  gap?: number;
  /** Default the list row height (56). */
  minHeight?: number;
  /** `start` for rows whose icon sits on the first line. Default `center`. */
  align?: 'center' | 'start';
  testID?: string;
}

/** A row inside a SkeletonListGroup, laid out like the list rows: leading, lines, trailing. */
export function SkeletonRow({
  children,
  leading,
  trailing,
  chevron = false,
  paddingVertical,
  gap = 0,
  minHeight,
  align = 'center',
  testID,
}: SkeletonRowProps) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.row,
        {
          gap: theme.space[12],
          paddingVertical: paddingVertical ?? theme.space[12],
          minHeight: minHeight ?? theme.size.listRow,
          alignItems: align === 'start' ? 'flex-start' : 'center',
        },
      ]}
    >
      {leading}
      <View style={[styles.flex, { gap }]}>{children}</View>
      {trailing}
      {chevron ? <View style={{ width: theme.size.iconMd }} /> : null}
    </View>
  );
}

export interface SkeletonListGroupProps {
  children: ReactNode;
  /** Keeps the place of the group's section label (ListGroup `title`). */
  title?: boolean;
  /** Width of the label bar. Default 35 %. */
  titleWidth?: DimensionValue;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** A ListGroup (label, card, dividers) with skeleton rows inside. */
export function SkeletonListGroup({
  children,
  title = false,
  titleWidth = '35%',
  style,
  testID,
}: SkeletonListGroupProps) {
  const theme = useTheme();
  return (
    <View style={[{ gap: theme.space[8] }, style]} testID={testID}>
      {title ? (
        <SkeletonText variant="labelGroup" width={titleWidth} style={{ paddingHorizontal: theme.space[4] }} />
      ) : null}
      <ListGroup>{children}</ListGroup>
    </View>
  );
}

export interface SkeletonCardProps {
  children: ReactNode;
  /** Same as Card: default 16. */
  padding?: number;
  /** Space between the children. Default 0. */
  gap?: number;
  tone?: 'surface' | 'sunken';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The real card chrome (outline, radius 12) around skeleton content: the frame never changes. */
export function SkeletonCard({ children, padding, gap = 0, tone, style, testID }: SkeletonCardProps) {
  return (
    <Card padding={padding} tone={tone} style={style} testID={testID}>
      <SunkenContext.Provider value={tone === 'sunken'}>
        <View style={{ gap }}>{children}</View>
      </SunkenContext.Provider>
    </Card>
  );
}

export interface SkeletonStatProps {
  /** Role of the label line. Default `labelCaption`. */
  label?: TextVariant;
  /** Role of the value line. Default `numeralRow`. */
  value?: TextVariant;
  labelWidth?: DimensionValue;
  valueWidth?: DimensionValue;
  style?: StyleProp<ViewStyle>;
}

/** A labelled figure (label above, value below), as in summary cards and balances. */
export function SkeletonStat({
  label = 'labelCaption',
  value = 'numeralRow',
  labelWidth = '70%',
  valueWidth = '45%',
  style,
}: SkeletonStatProps) {
  return (
    <View style={style}>
      <SkeletonText variant={label} width={labelWidth} />
      <SkeletonText variant={value} width={valueWidth} />
    </View>
  );
}

// ---------------------------------------------------------------- Images

export interface LoadingImageProps extends ImageProps {
  /** Radius of the placeholder; the frame around the image usually clips it. Default 0. */
  placeholderRadius?: number;
  /** Where the placeholder sits while the image loads. Default: the image's own frame. */
  placeholderStyle?: StyleProp<ViewStyle>;
}

/** An image with a pulsing placeholder in its place until it has loaded (or failed). */
export function LoadingImage({
  onLoad,
  onError,
  placeholderRadius = 0,
  placeholderStyle,
  ...rest
}: LoadingImageProps) {
  const [settled, setSettled] = useState(false);
  return (
    <>
      {settled ? null : (
        <Skeleton
          radius={placeholderRadius}
          height="100%"
          style={placeholderStyle ?? StyleSheet.absoluteFill}
          testID={rest.testID ? `${rest.testID}-placeholder` : undefined}
        />
      )}
      <Image
        {...rest}
        onLoad={(event) => {
          setSettled(true);
          onLoad?.(event);
        }}
        onError={(event) => {
          setSettled(true);
          onError?.(event);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  line: { justifyContent: 'center' },
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
