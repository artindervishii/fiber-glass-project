'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Counter } from '../data/Counter';

/*
 * Tabs: 24 px apart on a bottom rule, all FGA/Body/Strong; the active tab is primary text with a 2 px ink
 * underline and a tinted counter, the others tertiary with a grey counter. The rule is an inset shadow (not a
 * border the tabs overlap with a negative margin), so the row scrolls sideways on narrow screens without
 * overflowing vertically; the focus ring is drawn inside the tab, where the scrolling row cannot clip it.
 */

const tabClasses = cn(
  'relative inline-flex h-40 shrink-0 items-center gap-6 rounded-t-cell border-b-2 border-transparent fga-body-strong whitespace-nowrap text-admin-text-tertiary transition-colors duration-150 outline-none',
  'hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
);
const activeClasses = 'border-text-primary text-text-primary';

const listClasses = 'relative flex items-end gap-24 overflow-x-auto overflow-y-hidden shadow-tab-rule';

export interface TabItem<V extends string = string> {
  value: V;
  label: ReactNode;
  count?: number;
}

function TabLabel({ label, count, active }: { label: ReactNode; count?: number; active: boolean }) {
  return (
    <>
      {label}
      {count !== undefined ? (
        <>
          {' '}
          <Counter value={count} tone={active ? 'accent' : 'neutral'} />
        </>
      ) : null}
    </>
  );
}

export interface TabsProps<V extends string> {
  value: V;
  onValueChange: (value: V) => void;
  items: readonly TabItem<V>[];
  'aria-label': string;
  /** One child per item, in the same order, each rendered as that tab's panel. Omit for filter tabs. */
  panels?: readonly ReactNode[];
  className?: string;
}

/** Tabs that switch content or a list filter (All · Active · Invited · Inactive). */
export function Tabs<V extends string>({
  value,
  onValueChange,
  items,
  panels,
  className,
  ...aria
}: TabsProps<V>) {
  return (
    <TabsPrimitive.Root
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
      className={className}
    >
      <TabsPrimitive.List className={listClasses} {...aria}>
        {items.map((item) => (
          <TabsPrimitive.Trigger
            key={item.value}
            value={item.value}
            className={cn(
              tabClasses,
              'data-[state=active]:border-text-primary data-[state=active]:text-text-primary',
            )}
          >
            <TabLabel label={item.label} count={item.count} active={item.value === value} />
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {panels?.map((panel, index) => {
        const item = items[index];
        return item ? (
          <TabsPrimitive.Content key={item.value} value={item.value} className="outline-none">
            {panel}
          </TabsPrimitive.Content>
        ) : null;
      })}
    </TabsPrimitive.Root>
  );
}

export interface TabLinkItem {
  href: Route;
  label: ReactNode;
  count?: number;
  active: boolean;
}

/** Tabs that are pages (a record's Overview · Attendance · Corrections · Documents). */
export function TabLinks({
  items,
  className,
  ...aria
}: {
  items: readonly TabLinkItem[];
  className?: string;
  'aria-label': string;
}) {
  const navRef = useRef<HTMLElement>(null);
  const activeHref = items.find((item) => item.active)?.href;
  // On a narrow screen the row scrolls sideways: bring the open page's tab into view, without moving the page.
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link) return;
    const row = nav.getBoundingClientRect();
    const tab = link.getBoundingClientRect();
    if (tab.left < row.left) nav.scrollLeft += tab.left - row.left;
    else if (tab.right > row.right) nav.scrollLeft += tab.right - row.right;
  }, [activeHref]);
  return (
    <nav ref={navRef} className={cn(listClasses, className)} {...aria}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? 'page' : undefined}
          className={cn(tabClasses, item.active && activeClasses)}
        >
          <TabLabel label={item.label} count={item.count} active={item.active} />
        </Link>
      ))}
    </nav>
  );
}
