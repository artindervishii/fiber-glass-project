'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Counter } from '../data/Counter';

/*
 * Tabs from the Top bar, breadcrumbs, tabs board: 24 px apart on a bottom border; the active tab is
 * FGA/Body/Strong with a 2 px cyan underline and an accent counter, the others tertiary with a grey counter.
 */

const tabClasses = cn(
  'relative -mb-px inline-flex h-40 shrink-0 items-center gap-6 border-b-2 border-transparent fga-body-default font-medium whitespace-nowrap text-admin-text-tertiary outline-none',
  'hover:text-text-primary focus-visible:shadow-focus-ring',
);
const activeClasses = 'border-brand-fiber-cyan font-semibold text-text-primary';

const listClasses = 'flex items-end gap-24 overflow-x-auto border-b border-admin-border-default';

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
              'data-[state=active]:border-brand-fiber-cyan data-[state=active]:font-semibold data-[state=active]:text-text-primary',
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
  return (
    <nav className={cn(listClasses, className)} {...aria}>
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
