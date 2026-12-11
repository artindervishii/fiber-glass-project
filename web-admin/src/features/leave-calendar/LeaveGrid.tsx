'use client';

import { ChevronDown, ChevronRight, Users } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useFormatter, useTranslations } from 'next-intl';
import { Fragment, type ReactNode, useState } from 'react';
import { Avatar } from '@/components/data/Avatar';
import { Button } from '@/components/button/Button';
import type { IsoDate } from '@/components/date/dates';
import type { components } from '@/api/schema';
import type { LeaveCalendarEntry } from '@/features/leave/api';
import { isWeekend, type LeaveBar, leaveBars } from '@/features/leave/leaveView';
import { useFormat } from '@/features/reports/format';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';

type IdName = components['schemas']['IdName'];

/*
 * The leave grid: employees down the side, days across, one bar per leave request from its first to its last
 * leave day in the period. Weekends and public holidays (per employee's region) are shaded. Used by the Leave
 * Calendar (month and week) and by a leave request's availability card.
 */

export interface LeaveGridGroup {
  key: string;
  team?: IdName;
  entries: readonly LeaveCalendarEntry[];
}

export interface LeaveGridProps {
  label: string;
  dates: readonly IsoDate[];
  /** Team groups with a collapsible header, or a single group without one. */
  groups: readonly LeaveGridGroup[];
  showGroupHeaders: boolean;
  holidays: Map<string, Map<IsoDate, string>>;
  today: IsoDate;
  showPending: boolean;
  density: 'month' | 'week';
  /** The request whose availability is shown: drawn as "This request". */
  highlight?: string;
  /** Opens the availability of a team on a day; the group header gets a button, day cells a click target. */
  onPickDay?: (group: LeaveGridGroup, date: IsoDate) => void;
}

const BAR_TONE: Record<LeaveBar['type'], string> = {
  ANNUAL: 'bg-accent-subtle text-text-accent-on-subtle',
  SICK: 'bg-admin-status-violet-subtle text-admin-status-violet-text',
  UNPAID: 'bg-status-neutral-subtle text-admin-text-secondary',
  OTHER: 'bg-status-neutral-subtle text-admin-text-secondary',
};

export function LeaveGrid({
  label,
  dates,
  groups,
  showGroupHeaders,
  holidays,
  today,
  showPending,
  density,
  highlight,
  onPickDay,
}: LeaveGridProps) {
  const t = useTranslations('leaveCalendar.grid');
  const formatter = useFormatter();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const nameWidth = density === 'week' ? 16 : 14;
  const dayWidth = density === 'week' ? 6 : 1.75;
  const anyHoliday = (date: IsoDate) => {
    for (const region of holidays.values()) {
      const name = region.get(date);
      if (name) return name;
    }
    return undefined;
  };
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    // Relative: the screen-reader texts in the cells are absolutely positioned and would otherwise widen the page.
    <div className="relative overflow-x-auto">
      <table
        aria-label={label}
        className="w-full table-fixed border-collapse"
        style={{ minWidth: `${nameWidth + dates.length * dayWidth}rem` }}
      >
        <colgroup>
          <col style={{ width: `${nameWidth}rem` }} />
          {dates.map((date) => (
            <col key={date} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-admin-border-default">
            <th scope="col" className="px-16 py-8 text-left fga-label text-admin-text-tertiary">
              {t('employee')}
            </th>
            {dates.map((date) => {
              const holiday = anyHoliday(date);
              const muted = isWeekend(date) || Boolean(holiday);
              const day = new Date(`${date}T00:00:00Z`);
              return (
                <th
                  key={date}
                  scope="col"
                  title={holiday}
                  className={cn(
                    'px-0 py-6 text-center fga-caption font-normal tabular-nums',
                    muted ? 'bg-surface-sunken text-admin-text-tertiary' : 'text-admin-text-secondary',
                  )}
                >
                  <span className="block">
                    {formatter.dateTime(day, {
                      weekday: density === 'week' ? 'short' : 'narrow',
                      timeZone: 'UTC',
                    })}
                  </span>
                  <span
                    className={cn(
                      'mx-auto mt-2 flex h-20 w-fit min-w-20 items-center justify-center rounded-full px-4 fga-body-strong',
                      date === today
                        ? 'bg-action-primary text-action-on-primary'
                        : muted
                          ? 'text-admin-text-tertiary'
                          : 'text-text-primary',
                    )}
                  >
                    {formatter.dateTime(day, { day: 'numeric', timeZone: 'UTC' })}
                  </span>
                  {date === today ? <span className="sr-only">{t('today')}</span> : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.key);
            return (
              <Fragment key={group.key}>
                {showGroupHeaders ? (
                  <tr className="border-b border-admin-border-default bg-admin-surface-subtle">
                    <th scope="rowgroup" className="px-8 py-6 text-left">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => toggle(group.key)}
                          aria-expanded={!isCollapsed}
                          className="flex min-w-0 flex-1 items-center gap-4 rounded-control px-4 py-2 text-left outline-none hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring"
                        >
                          {isCollapsed ? (
                            <ChevronRight aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
                          ) : (
                            <ChevronDown aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
                          )}
                          <span className="line-clamp-2 fga-body-strong text-text-primary">
                            {group.team?.name ?? t('noTeam')}
                          </span>
                          <span className="shrink-0 fga-caption text-admin-text-tertiary tabular-nums">
                            {group.entries.length}
                          </span>
                        </button>
                        {onPickDay ? (
                          <Button
                            variant="ghost"
                            size="small"
                            aria-label={t('availabilityOf', { team: group.team?.name ?? t('noTeam') })}
                            title={t('availability')}
                            onClick={() =>
                              onPickDay(group, dates.includes(today) ? today : (dates[0] ?? today))
                            }
                          >
                            <Users aria-hidden strokeWidth={1.75} />
                          </Button>
                        ) : null}
                      </div>
                    </th>
                    {dates.map((date) => (
                      <td
                        key={date}
                        onClick={onPickDay ? () => onPickDay(group, date) : undefined}
                        className={cn(
                          isWeekend(date) || anyHoliday(date) ? 'bg-surface-sunken' : undefined,
                          onPickDay && 'cursor-pointer hover:bg-status-neutral-subtle',
                        )}
                      />
                    ))}
                  </tr>
                ) : null}
                {isCollapsed
                  ? null
                  : group.entries.map((entry) => (
                      <EmployeeRow
                        key={entry.employee.id}
                        entry={entry}
                        dates={dates}
                        regionHolidays={holidays.get(entry.holidayRegion)}
                        showPending={showPending}
                        density={density}
                        highlight={highlight}
                      />
                    ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function EmployeeRow({
  entry,
  dates,
  regionHolidays,
  showPending,
  density,
  highlight,
}: {
  entry: LeaveCalendarEntry;
  dates: readonly IsoDate[];
  regionHolidays: Map<IsoDate, string> | undefined;
  showPending: boolean;
  density: 'month' | 'week';
  highlight?: string;
}) {
  const bars = leaveBars(entry.days).filter((bar) => showPending || bar.status === 'APPROVED');
  const first = dates[0];
  const last = dates.at(-1);
  const cells: ReactNode[] = [];
  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index]!;
    const bar = bars.find((candidate) =>
      index === 0 ? candidate.from <= date && candidate.to >= date : candidate.from === date,
    );
    if (bar && first && last) {
      const end = bar.to > last ? last : bar.to;
      const span = dates.indexOf(end) - index + 1;
      cells.push(
        <td key={date} colSpan={span} className="px-2 py-4">
          <Bar
            bar={bar}
            name={entry.employee.displayName}
            span={span}
            density={density}
            current={bar.leaveRequestId === highlight}
          />
        </td>,
      );
      index += span - 1;
      continue;
    }
    const holiday = regionHolidays?.get(date);
    cells.push(
      <td
        key={date}
        title={holiday}
        className={isWeekend(date) || holiday ? 'bg-surface-sunken' : undefined}
      />,
    );
  }
  const current = bars.some((bar) => bar.leaveRequestId === highlight);
  return (
    <tr className="h-table-row-compact border-b border-admin-border-default last:border-b-0">
      <th scope="row" className="px-16 text-left font-normal">
        <span className="flex min-w-0 items-center gap-8">
          <Avatar name={entry.employee.displayName} size="small" />
          <span
            className={cn(
              'truncate',
              current ? 'fga-body-strong text-text-primary' : 'fga-body-default text-text-primary',
            )}
          >
            {entry.employee.displayName}
          </span>
        </span>
      </th>
      {cells}
    </tr>
  );
}

function Bar({
  bar,
  name,
  span,
  density,
  current,
}: {
  bar: LeaveBar;
  name: string;
  span: number;
  density: 'month' | 'week';
  current: boolean;
}) {
  const t = useTranslations('leaveCalendar.grid');
  const tType = useTranslations('leave.type');
  const format = useFormat();
  const range = format.range(bar.from, bar.to);
  const pending = bar.status === 'PENDING';
  const full = t(pending ? 'barPending' : 'barApproved', { name, type: tType(bar.type), range });
  const wide = density === 'week' ? span >= 2 : span >= 5;
  const medium = density === 'week' || span >= 3;
  const visible = current
    ? t('thisRequest', { range: wide ? range : '' })
    : wide
      ? `${pending ? `${t('pendingShort')} · ` : ''}${tType(bar.type)} · ${range}`
      : medium
        ? tType(bar.type)
        : '';
  return (
    <Link
      href={recordRoutes.leaveRequest(bar.leaveRequestId) as Route}
      title={full}
      className={cn(
        'flex h-24 min-w-0 items-center rounded-cell px-6 fga-caption outline-none focus-visible:shadow-focus-ring',
        // The request on screen keeps a strong outline; like every bar, dashed only while it is pending.
        current && pending
          ? 'border border-dashed border-text-primary bg-surface-default text-text-primary'
          : current
            ? cn('border border-text-primary', BAR_TONE[bar.type])
            : pending
              ? 'border border-dashed border-status-warning bg-surface-default text-status-warning-text'
              : BAR_TONE[bar.type],
      )}
    >
      <span aria-hidden className="truncate">
        {visible}
      </span>
      <span className="sr-only">{full}</span>
    </Link>
  );
}
