import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

type ScrollViewRef = ComponentRef<typeof ScrollView>;
type ViewRef = ComponentRef<typeof View>;

/** Anchor name of the block's last element, e.g. the buttons under a form. */
export const KEEP_IN_VIEW_END = 'end';

export interface RevealInput {
  /** Current scroll offset. */
  offset: number;
  /** Height of the scroll view (above the keyboard). */
  viewport: number;
  /** Top part of the scroll view that content scrolls under, e.g. the status bar. */
  topInset: number;
  /** Space kept above the field and below the end. */
  margin: number;
  /** Top of the focused field (its label) in the scroll content. */
  fieldTop: number;
  /** Bottom of the block's end in the scroll content. */
  endBottom: number;
}

/**
 * The scroll offset that shows everything from the focused field down to the block's end, moving as little as
 * possible. When the block is taller than the space, the focused field wins.
 */
export function revealOffset({
  offset,
  viewport,
  topInset,
  margin,
  fieldTop,
  endBottom,
}: RevealInput): number {
  const showsEnd = endBottom + margin - viewport;
  const showsField = fieldTop - margin - topInset;
  return Math.max(0, Math.min(Math.max(offset, showsEnd), showsField));
}

export interface KeepFocusedInViewOptions {
  /** True while the keyboard is up and the layout around it has settled (no animation still moving it). */
  ready: boolean;
  topInset?: number;
  margin: number;
}

/**
 * Keeps a form's focused field and what follows it, down to the `KEEP_IN_VIEW_END` anchor (the buttons), in
 * view above the keyboard: when the keyboard has opened, when focus moves and when the keyboard changes size.
 * Each field's outer view registers with `anchor(name)` (with `collapsable={false}` so Android keeps it) and
 * reports `focus(name)` / `blur(name)`; the scroll view takes `scrollRef` and `onScroll`.
 */
export function useKeepFocusedInView({ ready, topInset = 0, margin }: KeepFocusedInViewOptions) {
  const scrollRef = useRef<ScrollViewRef>(null);
  const anchors = useRef(new Map<string, ViewRef>());
  const anchorRefs = useRef(new Map<string, (view: ViewRef | null) => void>());
  const focused = useRef<string | null>(null);
  const offset = useRef(0);
  const readyRef = useRef(ready);
  const reduceMotion = useReducedMotion();

  const reveal = useCallback(() => {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    const viewportView = scroll?.getNativeScrollRef();
    const field = focused.current ? anchors.current.get(focused.current) : undefined;
    const end = anchors.current.get(KEEP_IN_VIEW_END);
    if (!scroll || !content || !viewportView || !field || !end) return;
    field.measureLayout(content, (_fx, fieldTop) => {
      end.measureLayout(content, (_ex, endTop, _ew, endHeight) => {
        viewportView.measure((_x, _y, _width, viewport) => {
          const target = revealOffset({
            offset: offset.current,
            viewport,
            topInset,
            margin,
            fieldTop,
            endBottom: endTop + endHeight,
          });
          if (Math.abs(target - offset.current) >= 1) {
            scroll.scrollTo({ y: target, animated: !reduceMotion });
          }
        });
      });
    });
  }, [topInset, margin, reduceMotion]);

  useEffect(() => {
    readyRef.current = ready;
    if (!ready) return undefined;
    // One frame so the keyboard-avoiding layout is committed before measuring.
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [ready, reveal]);

  useEffect(() => {
    // The keyboard can change height while open (another keyboard type, the suggestion strip).
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      if (readyRef.current) requestAnimationFrame(reveal);
    });
    return () => subscription.remove();
  }, [reveal]);

  const anchor = useCallback((name: string) => {
    let ref = anchorRefs.current.get(name);
    if (!ref) {
      ref = (view: ViewRef | null) => {
        if (view) anchors.current.set(name, view);
        else anchors.current.delete(name);
      };
      anchorRefs.current.set(name, ref);
    }
    return ref;
  }, []);

  const focus = useCallback(
    (name: string) => {
      focused.current = name;
      if (readyRef.current) reveal();
    },
    [reveal],
  );

  const blur = useCallback((name: string) => {
    if (focused.current === name) focused.current = null;
  }, []);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);

  return { scrollRef, onScroll, anchor, focus, blur };
}
