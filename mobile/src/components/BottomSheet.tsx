import { useEffect, type ComponentRef, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { Text } from './Text';
import { useKeyboard } from './useKeyboard';
import { useOverlayTransition } from './useOverlayTransition';

export const SHEET_DURATION_MS = 200;
export const SCRIM_DURATION_MS = 150;
const GRABBER_WIDTH = 40;
const GRABBER_HEIGHT = 4;
const DISMISS_DISTANCE_RATIO = 0.25;
const DISMISS_VELOCITY = 800;
const MAX_CONTENT_WIDTH = 480;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Line under the title ("Check your day before you confirm."). */
  subtitle?: string;
  children?: ReactNode;
  /** Stacked buttons kept above the bottom inset (12 px gap). */
  footer?: ReactNode;
  /** Scrim tap, swipe down and Android back close the sheet. Default true. */
  dismissible?: boolean;
  /**
   * For sheets with fields: title, content and buttons scroll together when the sheet doesn't fit between the
   * status bar and the keyboard. With the keyboard open the sheet doesn't drag, so a drag scrolls instead.
   */
  scrollable?: boolean;
  /** With `scrollable`: the scroll view, e.g. for `useKeepFocusedInView`. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  testID?: string;
}

/**
 * Bottom sheet: Overlay/Scrim, the raised surface with radius 12 and the overlay shadow, padding 20, grabber
 * 40 × 4. Moves in from below in 200 ms (scrim fades in 150 ms); with reduce motion it dissolves instead.
 * It sits on the keyboard when one is open (keyboardVerticalOffset 0: the modal starts at the top of the
 * window) and never reaches under the status bar.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissible = true,
  scrollable = false,
  scrollRef,
  onScroll,
  testID,
}: BottomSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const keyboard = useKeyboard();
  const { mounted, progress } = useOverlayTransition(visible, SHEET_DURATION_MS);
  const drag = useSharedValue(0);
  const sheetHeight = useSharedValue(windowHeight);

  useEffect(() => {
    if (visible) drag.set(0);
  }, [visible, drag]);

  // A form sheet with the keyboard open gives the keyboard all the room it can: it doesn't drag (a drag
  // scrolls), so it drops the grabber and its top spacing shrinks.
  const typing = scrollable && keyboard.visible;

  const pan = Gesture.Pan()
    .enabled(dismissible && !typing)
    .activeOffsetY(8)
    .onUpdate((event) => {
      drag.set(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      if (drag.get() > sheetHeight.get() * DISMISS_DISTANCE_RATIO || event.velocityY > DISMISS_VELOCITY) {
        runOnJS(onClose)();
      } else {
        drag.set(withTiming(0, { duration: SCRIM_DURATION_MS }));
      }
    });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * (SHEET_DURATION_MS / SCRIM_DURATION_MS)),
  }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: progress.value, transform: [{ translateY: drag.value }] }
      : { transform: [{ translateY: (1 - progress.value) * sheetHeight.value + drag.value }] },
  );

  if (!mounted) return null;

  const gap = theme.space[16];
  const header = title ? (
    <View style={{ gap: theme.space[4] }}>
      <Text variant="headingH2" accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text variant="bodyDefault" color="textSecondary">
          {subtitle}
        </Text>
      ) : null}
    </View>
  ) : null;
  const buttons = footer ? <View style={{ gap: theme.space[12] }}>{footer}</View> : null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) onClose();
      }}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlayScrim }, scrimStyle]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismissible ? onClose : undefined}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.dismiss')}
            disabled={!dismissible}
          />
        </Animated.View>
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={0}
          style={[styles.bottom, { paddingTop: insets.top + (typing ? theme.space[8] : theme.space[24]) }]}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              testID={testID}
              accessibilityViewIsModal
              onLayout={(event) => {
                sheetHeight.set(event.nativeEvent.layout.height);
              }}
              style={[
                styles.sheet,
                {
                  backgroundColor: theme.colors.surfaceRaised,
                  boxShadow: theme.elevation.overlay,
                  borderTopLeftRadius: theme.radius.sheet,
                  borderTopRightRadius: theme.radius.sheet,
                  paddingHorizontal: theme.space[20],
                  paddingTop: typing ? theme.space[20] : theme.space[24] + theme.space[4],
                  // The keyboard covers the home indicator / navigation bar, so its inset isn't needed then.
                  paddingBottom: keyboard.visible
                    ? theme.space[12]
                    : Math.max(insets.bottom, theme.space[16]) + theme.space[4],
                  gap,
                },
                sheetStyle,
              ]}
            >
              {typing ? null : (
                <View
                  style={[
                    styles.grabber,
                    { backgroundColor: theme.colors.borderStrong, top: theme.space[8] + theme.space[2] },
                  ]}
                />
              )}
              {scrollable ? (
                <ScrollView
                  ref={scrollRef}
                  testID={testID ? `${testID}-scroll` : undefined}
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  style={styles.scroll}
                  contentContainerStyle={{ gap }}
                  keyboardShouldPersistTaps="handled"
                  bounces={false}
                >
                  {header}
                  {children}
                  {buttons}
                </ScrollView>
              ) : (
                <>
                  {header}
                  {children}
                  {buttons}
                </>
              )}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bottom: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    alignSelf: 'stretch',
    maxWidth: MAX_CONTENT_WIDTH,
    width: '100%',
    marginHorizontal: 'auto',
    flexShrink: 1,
  },
  scroll: { flexShrink: 1 },
  grabber: {
    position: 'absolute',
    alignSelf: 'center',
    width: GRABBER_WIDTH,
    height: GRABBER_HEIGHT,
    borderRadius: GRABBER_HEIGHT / 2,
  },
});
