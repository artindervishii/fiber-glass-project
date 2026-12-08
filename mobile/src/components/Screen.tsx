import { useState, type ComponentRef, type ReactElement, type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type ColorName } from '@/theme';

/** Content column cap for foldables and tablets (handoff 3: "Cap the content column at 480 and centre it"). */
export const MAX_CONTENT_WIDTH = 480;

export interface ScreenProps {
  children: ReactNode;
  /** Fixed header (HomeHeader / ScreenHeader); never scrolls. */
  header?: ReactNode;
  /**
   * Buttons at the bottom. `inline` (default) puts them after a spacer inside the scroll view, so spare
   * height goes to the spacer and they scroll when space runs out. `pinned` keeps them fixed above the inset.
   */
  footer?: ReactNode;
  footerMode?: 'inline' | 'pinned';
  /** Default true. Without scroll the content fills the space (e.g. full-screen states). */
  scroll?: boolean;
  /** Safe-area edges this screen pads. Tab screens use ['top'] (the tab bar owns the bottom inset). */
  edges?: ('top' | 'bottom')[];
  /** Lifts content above the keyboard (forms). Default true. */
  keyboardAware?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  background?: ColorName;
  /** Gap between content blocks. Default 16. */
  gap?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** Draws a 1 px line under the header once the content scrolls under it (profile screens). */
  headerDividerOnScroll?: boolean;
  /** The scroll view (with `scroll`), e.g. to bring a marked field into view after a failed submit. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /** With `scroll`: the scroll position (e.g. for `useKeepFocusedInView`). */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  testID?: string;
}

/** Screen scaffold: safe areas, 20 px margins, 480 px column, keyboard handling, header/footer regions. */
export function Screen({
  children,
  header,
  footer,
  footerMode = 'inline',
  scroll = true,
  edges = ['top', 'bottom'],
  keyboardAware = true,
  refreshControl,
  background = 'backgroundApp',
  gap,
  contentStyle,
  headerDividerOnScroll = false,
  scrollRef,
  onScroll,
  testID,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const padTop = edges.includes('top') ? insets.top : 0;
  const padBottom = edges.includes('bottom') ? Math.max(insets.bottom, theme.space[16]) : theme.space[16];
  const columnGap = gap ?? theme.space[16];

  const column: StyleProp<ViewStyle> = [
    styles.column,
    { paddingHorizontal: theme.size.screenMargin, gap: columnGap },
  ];

  const inlineFooter =
    footer && footerMode === 'inline' ? (
      <View style={[styles.inlineFooter, { gap: theme.space[16], paddingTop: theme.space[16] }]}>
        {footer}
      </View>
    ) : null;

  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: theme.space[4],
          paddingBottom: footerMode === 'pinned' && footer ? theme.space[16] : padBottom,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={
        headerDividerOnScroll || onScroll
          ? (event) => {
              onScroll?.(event);
              if (!headerDividerOnScroll) return;
              const next = event.nativeEvent.contentOffset.y > 0;
              if (next !== scrolled) setScrolled(next);
            }
          : undefined
      }
    >
      <View style={[column, styles.grow, contentStyle]}>
        {children}
        {inlineFooter}
      </View>
    </ScrollView>
  ) : (
    <View
      style={[
        column,
        styles.flex,
        { paddingBottom: footerMode === 'pinned' && footer ? 0 : padBottom },
        contentStyle,
      ]}
    >
      {children}
      {inlineFooter}
    </View>
  );

  // Pinned buttons stay outside the keyboard-avoiding area: the keyboard covers them while typing, so the
  // fields keep the space (forms submit from the keyboard's Go key).
  const pinnedFooter =
    footer && footerMode === 'pinned' ? (
      <View style={[column, { paddingTop: theme.space[12], paddingBottom: padBottom, gap: theme.space[12] }]}>
        {footer}
      </View>
    ) : null;

  return (
    <View
      testID={testID}
      style={[styles.flex, { backgroundColor: theme.colors[background], paddingTop: padTop }]}
    >
      {header ? (
        <View
          style={[
            styles.header,
            headerDividerOnScroll && scrolled
              ? { borderBottomWidth: 1, borderBottomColor: theme.colors.borderDefault }
              : null,
          ]}
        >
          {header}
        </View>
      ) : null}
      {keyboardAware ? (
        // keyboardVerticalOffset 0: screens draw their own header, so this view's frame is already in window
        // coordinates.
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={styles.flex}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
      {pinnedFooter}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  scrollContent: { flexGrow: 1 },
  header: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  inlineFooter: { marginTop: 'auto' },
});
