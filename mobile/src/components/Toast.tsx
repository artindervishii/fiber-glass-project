import { CircleCheck, Info, Smartphone, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { useTheme, type ColorName } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

export type ToastTone = 'success' | 'saved' | 'error' | 'info';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  /** One inline action ("Retry", "Undo"). */
  action?: { label: string; onPress: () => void };
  /** `top` slides down under the status bar (default); `bottom` sits above the tab bar. */
  position?: 'top' | 'bottom';
  /** Default 3000 ms. */
  durationMs?: number;
}

interface ToastEntry extends Required<Pick<ToastOptions, 'message' | 'tone' | 'position' | 'durationMs'>> {
  id: number;
  action?: ToastOptions['action'];
}

interface ToastState {
  current: ToastEntry | null;
  queue: ToastEntry[];
  show: (options: ToastOptions) => void;
  dismiss: (id: number) => void;
}

export const TOAST_DURATION_MS = 3000;
const SLIDE_MS = 200;
const FADE_MS = 200;
const SLIDE_OFFSET = 16;

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  queue: [],
  show: (options) => {
    const entry: ToastEntry = {
      id: nextId++,
      message: options.message,
      tone: options.tone ?? 'success',
      position: options.position ?? 'top',
      durationMs: options.durationMs ?? TOAST_DURATION_MS,
      action: options.action,
    };
    set((state) => (state.current ? { queue: [...state.queue, entry] } : { current: entry }));
  },
  dismiss: (id) =>
    set((state) => {
      if (state.current?.id !== id) return { queue: state.queue.filter((t) => t.id !== id) };
      const [next, ...rest] = state.queue;
      return { current: next ?? null, queue: rest };
    }),
}));

/** Shows a toast from anywhere (hooks, sync engine, mutations). */
export function showToast(options: ToastOptions): void {
  if (options.tone === 'error') haptics.warning();
  useToastStore.getState().show(options);
}

/** Toasts sit on the inverse surface (navy in light, off-white in dark); icons use the inverse tones. */
const TONES: Record<ToastTone, { icon: LucideIcon; color: ColorName }> = {
  success: { icon: CircleCheck, color: 'inverseSuccess' },
  saved: { icon: Smartphone, color: 'inverseTextSecondary' },
  error: { icon: TriangleAlert, color: 'inverseDanger' },
  info: { icon: Info, color: 'inverseTextSecondary' },
};

function ToastView({ entry, bottomOffset }: { entry: ToastEntry; bottomOffset: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const dismiss = useToastStore((s) => s.dismiss);
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    progress.set(withTiming(1, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) }));
    timer.current = setTimeout(() => {
      progress.set(
        withTiming(0, { duration: FADE_MS }, (done) => {
          if (done) runOnJS(dismiss)(entry.id);
        }),
      );
    }, entry.durationMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [entry, dismiss, progress]);

  const sign = entry.position === 'top' ? -1 : 1;
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * SLIDE_OFFSET * sign }],
  }));
  const tone = TONES[entry.tone];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { paddingHorizontal: theme.space[16] },
        entry.position === 'top'
          ? { top: insets.top + theme.space[4] }
          : { bottom: bottomOffset + insets.bottom + theme.space[8] },
        style,
      ]}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          {
            backgroundColor: theme.colors.inverseSurface,
            borderRadius: theme.radius.control,
            minHeight: theme.size.touchMinimum,
            paddingVertical: theme.space[12],
            paddingHorizontal: theme.space[16],
            gap: theme.space[12],
            boxShadow: theme.elevation.toast,
          },
        ]}
      >
        <Icon icon={tone.icon} size={theme.size.iconMd} color={theme.colors[tone.color]} />
        <Text variant="labelField" color="inverseText" style={styles.message}>
          {entry.message}
        </Text>
        {entry.action ? (
          <Pressable
            onPress={() => {
              entry.action?.onPress();
              dismiss(entry.id);
            }}
            accessibilityRole="button"
            hitSlop={theme.space[12]}
          >
            <Text variant="titleBanner" color="inverseText" style={styles.underline}>
              {entry.action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

/**
 * Renders the current toast above everything. Mount once in the root layout. `bottomOffset` keeps
 * bottom toasts above the tab bar.
 */
export function ToastHost({ bottomOffset = 0 }: { bottomOffset?: number }) {
  const current = useToastStore((s) => s.current);
  if (!current) return null;
  return <ToastView key={current.id} entry={current} bottomOffset={bottomOffset} />;
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 480 },
  message: { flex: 1 },
  underline: { textDecorationLine: 'underline' },
});
