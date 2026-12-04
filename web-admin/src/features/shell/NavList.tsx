'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Counter } from '@/components/data/Counter';
import { Tooltip } from '@/components/overlay/Tooltip';
import { cn } from '@/lib/cn';
import type { SidebarPreference } from '@/lib/preferences/sidebar';
import type { DashboardOverview, NavGroup, NavKey } from './navigation';

/**
 * Classes per sidebar width: `auto` switches from the icon rail to full width at 1280 px (desktop). On the rail
 * the group labels give way to a short divider.
 */
export const SIDEBAR_MODE = {
  expanded: {
    width: 'w-sidebar-expanded',
    label: '',
    wideOnly: '',
    railOnly: 'hidden',
    tooltip: undefined,
    firstGroup: 'pt-12',
    group: 'pt-20',
    firstHeading: 'h-20',
    heading: 'h-20',
    list: 'mt-4',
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
    heading: 'py-8',
    list: '',
  },
  auto: {
    width: 'w-sidebar-collapsed desktop:w-sidebar-expanded',
    label: 'sr-only desktop:not-sr-only',
    wideOnly: 'hidden desktop:flex',
    railOnly: 'desktop:hidden',
    tooltip: 'desktop:hidden',
    firstGroup: 'pt-12',
    group: 'desktop:pt-20',
    firstHeading: 'h-0 desktop:h-20',
    heading: 'py-8 desktop:h-20 desktop:py-0',
    list: 'desktop:mt-4',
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

/** The navigation groups, shared by the sidebar and the drawer below 1024 px. Active: navy tint and ink text. */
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
                'flex items-center px-12',
                groupIndex === 0 ? classes.firstHeading : classes.heading,
              )}
            >
              <h2 id={headingId} className={cn('fga-caption text-admin-sidebar-group-label', classes.label)}>
                {t(`groups.${group.key}`)}
              </h2>
              {groupIndex > 0 ? (
                <span
                  aria-hidden
                  className={cn('h-px w-16 shrink-0 bg-admin-sidebar-divider', classes.railOnly)}
                />
              ) : null}
            </div>
            <ul aria-labelledby={headingId} className={cn('flex flex-col gap-2', classes.list)}>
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
                      'relative flex h-32 items-center gap-8 rounded-control px-12 transition-colors duration-150 outline-none',
                      'focus-visible:shadow-focus-ring',
                      active
                        ? 'bg-admin-sidebar-item-active fga-body-strong text-text-primary'
                        : 'fga-body-default text-admin-sidebar-text hover:bg-status-neutral-subtle hover:text-text-primary',
                    )}
                  >
                    <span className="relative flex shrink-0">
                      <Icon
                        aria-hidden
                        className={cn('size-16', active ? 'text-text-primary' : 'text-admin-text-tertiary')}
                        strokeWidth={active ? 2 : 1.75}
                      />
                      {pending ? (
                        <span
                          className={cn(
                            'absolute -top-2 -right-2 size-6 rounded-full bg-status-warning-text',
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
