import { useCallback, useRef, type ComponentRef, type RefObject } from 'react';
import type { ScrollView, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

type ScrollViewRef = ComponentRef<typeof ScrollView>;
type ViewRef = ComponentRef<typeof View>;

/**
 * Places on a scrolling screen that can be brought into view by name: each field's outer view registers with
 * `anchor(name)` (it needs `collapsable={false}` so Android keeps it), and `scrollTo(name)` scrolls so that
 * its top sits `margin` below the top of the scroll view.
 */
export function useFieldAnchors(scrollRef: RefObject<ScrollViewRef | null>, margin: number) {
  const anchors = useRef(new Map<string, ViewRef>());
  const reduceMotion = useReducedMotion();

  const anchor = useCallback(
    (name: string) => (view: ViewRef | null) => {
      if (view) anchors.current.set(name, view);
      else anchors.current.delete(name);
    },
    [],
  );

  const scrollTo = useCallback(
    (name: string) => {
      const scroll = scrollRef.current;
      const target = anchors.current.get(name);
      const content = scroll?.getInnerViewRef();
      if (!scroll || !target || !content) return;
      target.measureLayout(content, (_x, y) =>
        scroll.scrollTo({ y: Math.max(0, y - margin), animated: !reduceMotion }),
      );
    },
    [scrollRef, margin, reduceMotion],
  );

  return { anchor, scrollTo };
}
