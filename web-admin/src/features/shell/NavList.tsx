'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Counter } from '@/components/data/Counter';
import { Tooltip } from '@/components/overlay/Tooltip';
import { cn } from '@/lib/cn';
import type { SidebarPreference } from '@/lib/preferences/sidebar';
import type { DashboardOverview, NavGroup, NavKey } from './navigation';

/**
 * Classes per sidebar width: `auto` switches from the icon rail to full width at 1440 px (wide). On the rail
 * (Responsive · Laptop 1280) the group labels give way to a 24 px divider with 10 px above and below, and the
 * first item starts 12 px under the logo.
 */
export const SIDEBAR_MODE = {
  expanded: {
    width: 'w-sidebar-expanded',
    label: '',
    wideOnly: '',
    railOnly: 'hidden',
    tooltip: undefined,
    firstGroup: 'pt-16',
    group: 'pt-16',
    firstHeading: 'h-16',
    heading: 'h-16',
    list: 'mt-6',
  },
  collapsed: {
    width: 'w-sidebar-collapsed',
    label: 'sr-only',
    wideOnly: 'hidden',
    railOnly: '',
    tooltip: '',
    firstGroup: 'pt-12',
    group: '',
    firstHeading: 'h-0',
    heading: 'py-10',
    list: '',
  },
  auto: {
    width: 'w-sidebar-collapsed wide:w-sidebar-expanded',
    label: 'sr-only wide:not-sr-only',
    wideOnly: 'hidden wide:flex',
    railOnly: 'wide:hidden',
    tooltip: 'wide:hidden',
    firstGroup: 'pt-12 wide:pt-16',
    group: 'wide:pt-16',
    firstHeading: 'h-0 wide:h-16',
    heading: 'py-10 wide:h-16 wide:py-0',
    list: 'wide:mt-6',
  },
} as const satisfies Record<
  SidebarPreference,
  {
    width: string;
    label: string;
    wideOnly: string;
    railOnly: string;
    tooltip: string | undefined;
    firstGroup: string;
    group: string;
    firstHeading: string;
    heading: string;
    list: string;
  }
>;

export interface NavListProps {
  groups: readonly NavGroup[];
  activeKey?: NavKey;
  counters?: DashboardOverview;
  mode: SidebarPreference;
  onNavigate?: () => void;
}

/** The navigation groups of the dark sidebar, shared by the desktop sidebar and the phone/tablet drawer. */
export function NavList({ groups, activeKey, counters, mode, onNavigate }: NavListProps) {
  const t = useTranslations('shell');
  const classes = SIDEBAR_MODE[mode];
  return (
    <div className="flex flex-col">
      {groups.map((group, groupIndex) => {
        const headingId = `nav-group-${group.key}`;
        return (
          <div key={group.key} className={groupIndex === 0 ? classes.firstGroup : classes.group}>
            <div
              className={cn(
                'flex items-center px-10',
                groupIndex === 0 ? classes.firstHeading : classes.heading,
              )}
            >
              <h2 id={headingId} className={cn('fga-overline text-admin-sidebar-group-label', classes.label)}>
                {t(`groups.${group.key}`)}
              </h2>
              {groupIndex > 0 ? (
                <span
                  aria-hidden
                  className={cn('-mx-2 h-px w-24 shrink-0 bg-admin-sidebar-divider', classes.railOnly)}
                />
              ) : null}
            </div>
            <ul aria-labelledby={headingId} className={cn('flex flex-col', classes.list)}>
              {group.items.map((item) => {
                const active = item.key === activeKey;
                const label = t(`nav.${item.key}`);
                const count = counters && item.counter ? (item.counter(counters) ?? 0) : 0;
                const pending = count > 0 ? t('sidebar.pending', { count }) : undefined;
                const Icon = item.icon;
                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={cn(
                      'relative flex h-34 items-center gap-10 rounded-control px-10 transition-colors outline-none',
                      'focus-visible:shadow-focus-ring',
                      active
                        ? 'bg-admin-sidebar-item-active fga-body-strong text-text-on-brand'
                        : 'fga-body-default font-medium text-admin-sidebar-text hover:bg-admin-sidebar-item-active hover:text-text-on-brand',
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden
                        className="absolute -left-12 h-20 rounded-full border-l-3 border-brand-fiber-cyan"
                      />
                    ) : null}
                    <span className="relative flex shrink-0">
                      <Icon
                        aria-hidden
                        className={cn(
                          'size-18',
                          active ? 'text-brand-fiber-cyan' : 'text-admin-sidebar-text',
                        )}
                        strokeWidth={1.75}
                      />
                      {pending ? (
                        <span
                          className={cn(
                            'absolute -top-2 -right-2 size-6 rounded-full bg-status-warning',
                            classes.railOnly,
                          )}
                        >
                          <span className="sr-only">{pending}</span>
                        </span>
                      ) : null}
                    </span>
                    <span className={cn('min-w-0 flex-1 truncate', classes.label)}>{label}</span>
                    {pending ? <Counter value={count} label={pending} className={classes.wideOnly} /> : null}
                  </Link>
                );
                return (
                  <li key={item.key}>
                    {classes.tooltip === undefined ? (
                      link
                    ) : (
                      <Tooltip content={label} side="right" className={classes.tooltip}>
                        {link}
                      </Tooltip>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
