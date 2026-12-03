import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

/** Heights Screen adds around Home's content and its inline buttons (see `Screen`). */
export interface FooterChrome {
  /** Scroll content padding above the first block. */
  scrollTop: number;
  /** Column gap between the content and the inline footer. */
  columnGap: number;
  /** Inline footer padding above the buttons. */
  inlineTop: number;
  /** Scroll content padding below the buttons. */
  bottom: number;
}

/**
 * Whether the content and the buttons, laid out inline as drawn, fit the height Screen gives the
 * scroll view. Heights are taken at the drawn spacing, so the answer is the same in either mode.
 */
export function footerFits(
  sizes: { body: number; content: number; footer: number },
  chrome: FooterChrome,
): boolean {
  const needed =
    chrome.scrollTop + sizes.content + chrome.columnGap + chrome.inlineTop + sizes.footer + chrome.bottom;
  return needed <= sizes.body + 0.5;
}

/**
 * Home's buttons sit inline under the content, as drawn. When content and buttons do not fit (a
 * 360×640 phone while working), the buttons are pinned instead, so Stop Work never falls below the
 * fold; the timer and buttons keep their size (handoff 3 forbids shrinking them).
 *
 * `footerItems` is how many blocks the footer stacks (buttons and the hint line), to convert its
 * measured height between the inline and the pinned spacing.
 */
export function useFooterFit(footerItems: number) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [root, setRoot] = useState(0);
  const [header, setHeader] = useState(0);
  const [content, setContent] = useState(0);
  const [footer, setFooter] = useState<{ height: number; gap: number } | null>(null);

  const inlineGap = theme.space[16];
  const pinnedGap = theme.space[12];
  const chrome: FooterChrome = {
    scrollTop: theme.space[4],
    columnGap: theme.space[16],
    inlineTop: theme.space[16],
    bottom: theme.space[16],
  };
  const gaps = Math.max(0, footerItems - 1);
  const footerInline = footer ? footer.height + (inlineGap - footer.gap) * gaps : 0;
  const measured = root > 0 && content > 0 && footer !== null;
  const pinned = measured
    ? !footerFits({ body: root - insets.top - header, content, footer: footerInline }, chrome)
    : false;
  const footerGap = pinned ? pinnedGap : inlineGap;

  return {
    pinned,
    /** Space between the footer's blocks: Screen's spacing for the mode in use. */
    footerGap,
    onRootLayout: (event: LayoutChangeEvent) => setRoot(event.nativeEvent.layout.height),
    onHeaderLayout: (event: LayoutChangeEvent) => setHeader(event.nativeEvent.layout.height),
    onContentLayout: (event: LayoutChangeEvent) => setContent(event.nativeEvent.layout.height),
    onFooterLayout: (event: LayoutChangeEvent) =>
      setFooter({ height: event.nativeEvent.layout.height, gap: footerGap }),
  };
}
