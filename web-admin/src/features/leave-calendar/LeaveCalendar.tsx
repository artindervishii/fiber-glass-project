'use client';

import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { addDaysIso, addMonthsIso, type IsoDate, startOfMonthIso, todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState, NoResults } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { Checkbox } from '@/components/form/Choice';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Drawer } from '@/components/overlay/Drawer';
import { FilterBar } from '@/components/table/FilterBar';
import { Pagination } from '@/components/table/Pagination';
import { type LeaveCalendarEntry, useLeaveCalendar } from '@/features/leave/api';
import { datesBetween, holidayIndex, isWeekend, leaveBars } from '@/features/leave/leaveView';
import { useFormat } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { useDebounced } from '@/features/search/api';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { LeaveGrid, type LeaveGridGroup } from './LeaveGrid';

type Mode = 'month' | 'week';
const PAGE_SIZE = 100;

function mondayOf(iso: IsoDate): IsoDate {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDaysIso(iso, -((weekday + 6) % 7));
}

function periodOf(mode: Mode, anchor: IsoDate): { from: IsoDate; to: IsoDate } {
  if (mode === 'week') {
    const from = mondayOf(anchor);
    return { from, to: addDaysIso(from, 6) };
  }
  const from = startOfMonthIso(anchor);
  return { from, to: addDaysIso(addMonthsIso(from, 1), -1) };
}

/** Employees grouped by team in the order the backend sorted them; employees without a team come last. */
function groupByTeam(entries: readonly LeaveCalendarEntry[]): LeaveGridGroup[] {
  const groups = new Map<string, LeaveGridGroup & { entries: LeaveCalendarEntry[] }>();
  for (const entry of entries) {
    const key = entry.team?.id ?? '';
    const group = groups.get(key) ?? { key: key || 'none', team: entry.team, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (!a.team) return 1;
    if (!b.team) return -1;
    return a.team.name.localeCompare(b.team.name);
  });
}

/** Leave Calendar (10): approved and pending leave of the employees in scope, by month or week. */
export function LeaveCalendar() {
  const t = useTranslations('leaveCalendar');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('leave.read', 'TEAM')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('leaveCalendar')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Calendar />;
}

function Calendar() {
  const t = useTranslations('leaveCalendar');
  const format = useFormat();
  const timeZone = useTimeZone() ?? 'UTC';
  const today = todayIn(timeZone);
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState<IsoDate>(today);
  const [teamId, setTeamId] = useState<string>();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search.trim(), 300);
  const [showPending, setShowPending] = useState(true);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<{ group: LeaveGridGroup; date: IsoDate }>();

  const period = periodOf(mode, anchor);
  const calendar = useLeaveCalendar({ ...period, teamId, search: debounced, page, size: PAGE_SIZE });
  const dates = useMemo(() => datesBetween(period.from, period.to), [period.from, period.to]);
  const holidays = useMemo(() => holidayIndex(calendar.data), [calendar.data]);
  const groups = useMemo(() => groupByTeam(calendar.data?.items ?? []), [calendar.data]);
  const holidayList = (calendar.data?.holidays ?? []).flatMap((region) =>
    region.holidays.map((holiday) => ({ ...holiday, region: region.region })),
  );
  const regions = new Set(holidayList.map((holiday) => holiday.region));

  const move = (step: number) => {
    setAnchor((current) =>
      mode === 'week'
        ? addDaysIso(mondayOf(current), step * 7)
        : addMonthsIso(startOfMonthIso(current), step),
    );
    setPage(0);
  };
  const label = mode === 'week' ? format.range(period.from, period.to) : format.month(period.from);
  const filtered = Boolean(teamId || debounced);
  const notAllowed = calendar.error instanceof ApiError && calendar.error.status === 403;

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <>
            <div className="flex items-center gap-4">
              <IconButton
                label={mode === 'week' ? t('previousWeek') : t('previousMonth')}
                icon={<ChevronLeft strokeWidth={1.75} />}
                onClick={() => move(-1)}
              />
              <span
                aria-live="polite"
                className="min-w-[10rem] px-4 text-center fga-body-strong text-text-primary tabular-nums"
              >
                {label}
              </span>
              <IconButton
                label={mode === 'week' ? t('nextWeek') : t('nextMonth')}
                icon={<ChevronRight strokeWidth={1.75} />}
                onClick={() => move(1)}
              />
            </div>
            <Button
              size="large"
              onClick={() => {
                setAnchor(today);
                setPage(0);
              }}
            >
              {t('today')}
            </Button>
            <SegmentedControl
              aria-label={t('modeLabel')}
              value={mode}
              onValueChange={(next) => {
                setMode(next);
                setPage(0);
              }}
              options={[
                { value: 'month', label: t('month') },
                { value: 'week', label: t('week') },
              ]}
            />
          </>
        }
      />
      {notAllowed ? (
        <PermissionDenied area={t('title')}>{t('denied')}</PermissionDenied>
      ) : (
        <Card flush>
          <div className="border-b border-admin-border-default">
            <FilterBar
              search={{
                value: search,
                onValueChange: (next) => {
                  setSearch(next);
                  setPage(0);
                },
                label: t('search'),
                placeholder: t('search'),
              }}
              filters={
                <>
                  <TeamFilter
                    value={teamId}
                    onChange={(next) => {
                      setTeamId(next);
                      setPage(0);
                    }}
                  />
                  <Checkbox checked={showPending} onCheckedChange={setShowPending} label={t('showPending')} />
                </>
              }
            />
          </div>
          {calendar.isPending ? (
            <div role="status" aria-label={t('loading')} className="flex flex-col gap-8 p-16">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-24 w-full" />
              ))}
            </div>
          ) : calendar.isError ? (
            <div className="p-16">
              <ErrorState
                error={calendar.error}
                title={t('failed')}
                onRetry={() => void calendar.refetch()}
                retrying={calendar.isRefetching}
              />
            </div>
          ) : calendar.data.items.length === 0 ? (
            <div className="p-16">
              {filtered ? (
                <NoResults
                  onClear={() => {
                    setTeamId(undefined);
                    setSearch('');
                    setPage(0);
                  }}
                >
                  {t('emptyFiltered')}
                </NoResults>
              ) : (
                <EmptyState icon={<CalendarRange strokeWidth={1.75} />} title={t('emptyTitle')}>
                  {t('emptyBody')}
                </EmptyState>
              )}
            </div>
          ) : (
            <div aria-busy={calendar.isFetching && calendar.isPlaceholderData}>
              <LeaveGrid
                label={t('gridLabel', { period: label })}
                dates={dates}
                groups={groups}
                showGroupHeaders
                holidays={holidays}
                today={today}
                showPending={showPending}
                density={mode}
                onPickDay={(group, date) => setPicked({ group, date })}
              />
              {calendar.data.totalPages > 1 ? (
                <Pagination
                  page={calendar.data}
                  onPageChange={setPage}
                  itemsLabel={(total) => t('items', { count: total })}
                  className="border-t border-admin-border-default"
                />
              ) : null}
            </div>
          )}
          <div className="flex flex-col gap-8 border-t border-admin-border-default px-16 py-12">
            <Legend />
            {holidayList.length > 0 ? (
              <p className="fga-caption text-admin-text-tertiary">
                {t('holidays', {
                  list: holidayList
                    .map(
                      (holiday) =>
                        `${format.day(holiday.date)} · ${holiday.name}${regions.size > 1 ? ` (${holiday.region})` : ''}`,
                    )
                    .join(' · '),
                })}
              </p>
            ) : null}
          </div>
        </Card>
      )}
      {picked ? (
        <Availability
          group={picked.group}
          date={picked.date}
          dates={dates}
          holiday={picked.group.entries
            .map((entry) => holidays.get(entry.holidayRegion)?.get(picked.date))
            .find(Boolean)}
          onDateChange={(date) => setPicked({ group: picked.group, date })}
          onClose={() => setPicked(undefined)}
        />
      ) : null}
    </PageBody>
  );
}

function Legend() {
  const t = useTranslations('leaveCalendar.legend');
  const items = [
    { key: 'annual', className: 'bg-accent-subtle' },
    { key: 'sick', className: 'bg-admin-status-violet-subtle' },
    { key: 'other', className: 'bg-status-neutral-subtle' },
    { key: 'pending', className: 'border border-dashed border-status-warning bg-surface-default' },
    { key: 'holiday', className: 'bg-surface-sunken' },
  ] as const;
  return (
    <ul
      aria-hidden
      className="hidden flex-wrap items-center gap-12 fga-caption text-admin-text-tertiary desktop:flex"
    >
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-4">
          <span aria-hidden className={`size-12 rounded-cell ${item.className}`} />
          {t(item.key)}
        </li>
      ))}
    </ul>
  );
}

/** Who in a team is on leave, has a pending request, or is not on leave on one day. */
function Availability({
  group,
  date,
  dates,
  holiday,
  onDateChange,
  onClose,
}: {
  group: LeaveGridGroup;
  date: IsoDate;
  dates: readonly IsoDate[];
  holiday: string | undefined;
  onDateChange: (date: IsoDate) => void;
  onClose: () => void;
}) {
  const t = useTranslations('leaveCalendar.availability');
  const tType = useTranslations('leave.type');
  const tGrid = useTranslations('leaveCalendar.grid');
  const format = useFormat();
  const index = dates.indexOf(date);
  const sections = { APPROVED: [] as Item[], PENDING: [] as Item[], available: [] as LeaveCalendarEntry[] };
  type Item = { entry: LeaveCalendarEntry; line: string; requestId: string };
  for (const entry of group.entries) {
    const day = entry.days.find((candidate) => candidate.date === date);
    if (!day) {
      sections.available.push(entry);
      continue;
    }
    const bar = leaveBars(entry.days).find((candidate) => candidate.leaveRequestId === day.leaveRequestId);
    const line = bar ? `${tType(day.type)} · ${format.range(bar.from, bar.to)}` : tType(day.type);
    const bucket = day.status === 'PENDING' ? sections.PENDING : sections.APPROVED;
    bucket.push({ entry, line, requestId: day.leaveRequestId });
  }
  const team = group.team?.name ?? tGrid('noTeam');

  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('title', { team, day: format.dayFull(date) })}
      footer={<Button onClick={onClose}>{t('close')}</Button>}
    >
      <div className="flex flex-col gap-24">
        <div className="flex items-center justify-between gap-8">
          <Button variant="ghost" disabled={index <= 0} onClick={() => onDateChange(dates[index - 1]!)}>
            <ChevronLeft aria-hidden strokeWidth={1.75} />
            {t('previousDay')}
          </Button>
          <Button
            variant="ghost"
            disabled={index < 0 || index >= dates.length - 1}
            onClick={() => onDateChange(dates[index + 1]!)}
          >
            {t('nextDay')}
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </Button>
        </div>
        {holiday ? (
          <Banner tone="info" title={t('holiday', { name: holiday })}>
            {t('holidayBody')}
          </Banner>
        ) : isWeekend(date) ? (
          <Banner tone="info" title={t('weekend')}>
            {t('weekendBody')}
          </Banner>
        ) : null}
        <Section title={t('approved')} count={sections.APPROVED.length}>
          {sections.APPROVED.map((item) => (
            <Person
              key={item.entry.employee.id}
              entry={item.entry}
              line={item.line}
              requestId={item.requestId}
            />
          ))}
        </Section>
        <Section title={t('pending')} count={sections.PENDING.length}>
          {sections.PENDING.map((item) => (
            <Person
              key={item.entry.employee.id}
              entry={item.entry}
              line={item.line}
              requestId={item.requestId}
              pending
            />
          ))}
        </Section>
        <Section title={t('available')} count={sections.available.length}>
          {sections.available.map((entry) => (
            <Person key={entry.employee.id} entry={entry} line={entry.employee.employeeNumber} />
          ))}
        </Section>
        <p className="fga-caption text-admin-text-tertiary">{t('note')}</p>
      </div>
    </Drawer>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const t = useTranslations('leaveCalendar.availability');
  return (
    <section className="flex flex-col gap-8">
      <h3 className="flex items-center justify-between gap-8 fga-heading-card text-text-primary">
        {title}
        <span className="fga-caption text-admin-text-tertiary tabular-nums">{count}</span>
      </h3>
      {count === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('nobody')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-admin-border-default">{children}</ul>
      )}
    </section>
  );
}

function Person({
  entry,
  line,
  requestId,
  pending = false,
}: {
  entry: LeaveCalendarEntry;
  line: string;
  requestId?: string;
  pending?: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-12 py-8">
      <span className="flex min-w-0 items-center gap-8">
        <Avatar name={entry.employee.displayName} size="medium" />
        <span className="flex min-w-0 flex-col">
          {requestId ? (
            <Link
              href={recordRoutes.leaveRequest(requestId) as Route}
              className="truncate rounded-cell fga-body-strong text-text-primary outline-none hover:underline focus-visible:shadow-focus-ring"
            >
              {entry.employee.displayName}
            </Link>
          ) : (
            <span className="truncate fga-body-strong text-text-primary">{entry.employee.displayName}</span>
          )}
          <span className="truncate fga-caption text-admin-text-tertiary">{line}</span>
        </span>
      </span>
      {pending ? <StatusBadge status="PENDING" /> : null}
    </li>
  );
}
