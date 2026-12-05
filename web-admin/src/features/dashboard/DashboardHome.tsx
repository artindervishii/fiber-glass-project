'use client';

import { getISOWeek } from 'date-fns';
import {
  AlarmClockOff,
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  History,
  LayoutGrid,
  MapPinned,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTimeZone, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { StatusBar } from '@/components/data/Stat';
import { addDaysIso, toDate, todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { type DashboardOverview, useTeamOverview } from '../teams/api';
import { useAvailability } from '../teams/availability';
import { useWeekReviewOverview, type WeekReviewOverview, weekStartOf } from '../working-hours/api';
import { Figure } from '../working-hours/Figure';
import { progressRatio, useClockTime, useDayFormat, useDurationFormat } from '../working-hours/format';
import { type AttentionItem, type AttentionKey, attentionItems } from './attention';
import { useOvertimeRule } from '../working-hours/overtimeRule';
import { ComplianceCard } from '../qualifications/ComplianceCard';
import { SiteReportsHomeCard } from '../site-reports/HomeCard';

const ICONS: Record<AttentionKey, ReactNode> = {
  missingClockOuts: <AlarmClockOff strokeWidth={1.75} />,
  attendanceReviews: <MapPinned strokeWidth={1.75} />,
  pendingCorrections: <History strokeWidth={1.75} />,
  pendingLeave: <CalendarCheck strokeWidth={1.75} />,
  readyToApprove: <ClipboardCheck strokeWidth={1.75} />,
};

const ICON_TONES: Record<AttentionItem['tone'], string> = {
  danger: 'text-status-danger-text',
  warning: 'text-status-warning-text',
  neutral: 'text-admin-text-secondary',
};

/**
 * The start page below the greeting: what is waiting for a decision or a fix, who is working right now, and how
 * this week's hours stand. Every figure is the backend's; a part the account may not see is left out.
 */
export function DashboardHome() {
  const t = useTranslations('dashboard');
  const can = useCan();
  const zone = useTimeZone() ?? 'Europe/Berlin';
  const thisWeek = weekStartOf(todayIn(zone));
  const lastWeekStart = addDaysIso(thisWeek, -7);
  const hours = can('timesheets.read', 'TEAM');
  const overview = useTeamOverview(undefined);
  const current = useWeekReviewOverview({ weekStart: thisWeek }, hours);
  const previous = useWeekReviewOverview({ weekStart: lastWeekStart }, hours);

  // FORBIDDEN means the account holds none of the overview's parts: nothing to count, not a failure.
  const noOverview = overview.error instanceof ApiError && overview.error.status === 403;
  if (noOverview && !hours) {
    return (
      <EmptyState icon={<LayoutGrid strokeWidth={1.75} />} title={t('empty.title')}>
        {t('empty.body')}
      </EmptyState>
    );
  }

  const data = noOverview ? undefined : overview.data;
  const live = data?.attendance ? data : undefined;
  const compliance = data?.compliance;
  const siteReports = can('sitereports.read') ? data?.siteReports : undefined;
  return (
    <>
      <div
        className={cn(
          'grid items-start gap-card-gap',
          (live || overview.isPending) && 'desktop:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
        )}
      >
        <NeedsAttention
          overview={data}
          lastWeek={previous.data ? { weekStart: lastWeekStart, overview: previous.data } : undefined}
          loading={(overview.isPending && !noOverview) || (hours && previous.isPending)}
          error={noOverview ? previous.error : (overview.error ?? previous.error)}
          onRetry={() => {
            if (overview.isError) void overview.refetch();
            if (previous.isError) void previous.refetch();
          }}
        />
        {overview.isPending ? <RightNowSkeleton /> : live ? <RightNow overview={live} /> : null}
      </div>
      {compliance || siteReports ? (
        // Side by side from desktop width, each as tall as the other; one card alone takes the full width.
        // Hidden when empty (a compliance card without rows renders nothing), so it adds no gap.
        <div className="flex flex-col gap-card-gap empty:hidden desktop:flex-row desktop:*:flex-1">
          {compliance ? <ComplianceCard compliance={compliance} /> : null}
          {siteReports ? <SiteReportsHomeCard siteReports={siteReports} /> : null}
        </div>
      ) : null}
      {hours ? (
        <ThisWeek
          weekStart={thisWeek}
          overview={current.data}
          loading={current.isPending}
          error={current.error}
          onRetry={() => void current.refetch()}
        />
      ) : null}
    </>
  );
}

function NeedsAttention({
  overview,
  lastWeek,
  loading,
  error,
  onRetry,
}: {
  overview: DashboardOverview | undefined;
  lastWeek: { weekStart: string; overview: WeekReviewOverview } | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations('dashboard.attention');
  const items = attentionItems(overview, lastWeek);

  let body: ReactNode;
  if (error) body = <ErrorState error={error} title={t('failed')} onRetry={onRetry} />;
  else if (loading) {
    body = (
      <ul role="status" aria-label={t('loading')} className="divide-y divide-admin-border-default">
        {[0, 1, 2].map((row) => (
          <li key={row} className="flex items-center gap-12 px-16 py-12">
            <Skeleton className="size-16" />
            <div className="flex flex-1 flex-col gap-6">
              <Skeleton className="h-16 w-1/2" />
              <Skeleton className="h-12 w-1/3" />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (items.length === 0) {
    body = <EmptyState icon={<CircleCheck strokeWidth={1.75} />} title={t('none')} className="py-24" />;
  } else {
    body = (
      <ul className="divide-y divide-admin-border-default">
        {items.map((item) => (
          <li key={item.key}>
            <AttentionRow item={item} lastWeek={lastWeek} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Card title={t('title')} aria-label={t('title')} flush>
      {body}
    </Card>
  );
}

function AttentionRow({
  item,
  lastWeek,
}: {
  item: AttentionItem;
  lastWeek: { weekStart: string; overview: WeekReviewOverview } | undefined;
}) {
  const t = useTranslations('dashboard.attention');
  const day = useDayFormat();
  let hint: string;
  if (item.key !== 'readyToApprove') hint = t(`hint.${item.key}`);
  else if (!lastWeek) hint = '';
  else {
    const o = lastWeek.overview;
    const parts = [
      t('hint.readyToApprove', {
        week: getISOWeek(toDate(lastWeek.weekStart)),
        range: day.span(lastWeek.weekStart, addDaysIso(lastWeek.weekStart, 6)),
      }),
      t('approvedOf', { approved: o.approved, total: o.employees }),
    ];
    if (o.clarificationRequested > 0) parts.push(t('waiting', { count: o.clarificationRequested }));
    if (o.reopened > 0) parts.push(t('reopened', { count: o.reopened }));
    hint = parts.join(' · ');
  }
  return (
    <Link
      href={item.href}
      className={cn(
        'flex min-h-56 items-center gap-12 px-16 py-8 transition-colors duration-150 outline-none',
        'hover:bg-admin-surface-subtle focus-visible:bg-admin-surface-subtle',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
      )}
    >
      <span aria-hidden className={cn('flex shrink-0 [&_svg]:size-16', ICON_TONES[item.tone])}>
        {ICONS[item.key]}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="fga-body-strong text-text-primary tabular-nums">
          {t(`label.${item.key}`, { count: item.count })}
        </span>
        <span className="fga-caption text-admin-text-tertiary tabular-nums">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
    </Link>
  );
}

function RightNow({ overview }: { overview: DashboardOverview }) {
  const t = useTranslations('dashboard.now');
  const availability = useAvailability();
  const clock = useClockTime();
  // The leave segment only when the account may see leave; the others come with attendance.
  const segments = availability
    .segments(overview)
    .filter((segment) => segment.key !== 'onLeave' || overview.leave);
  const upcoming = overview.leave?.onLeaveNext7Days;
  return (
    <Card
      title={t('title')}
      aria-label={t('title')}
      description={t('updated', { time: clock(overview.generatedAt) })}
      actions={<HeaderLink href={'/attendance' as Route}>{t('open')}</HeaderLink>}
    >
      <div className="flex flex-col gap-16">
        <StatusBar segments={segments} label={t('label')} />
        <dl className="grid grid-cols-2 gap-x-16 gap-y-16 tablet:grid-cols-4 desktop:grid-cols-2">
          {segments.map((segment) => (
            <div key={segment.key} className="flex min-w-0 flex-col gap-4">
              <dt className="flex items-center gap-6 fga-label text-admin-text-tertiary">
                <span aria-hidden className={cn('size-8 shrink-0 rounded-full', segment.className)} />
                <span className="truncate">{segment.label}</span>
              </dt>
              <dd className="flex flex-col gap-2">
                <span className="fga-display-kpi text-text-primary tabular-nums">{segment.value}</span>
                {segment.key === 'onLeave' && upcoming !== undefined ? (
                  <span className="fga-caption text-admin-text-tertiary">
                    {t('upcomingLeave', { count: upcoming })}
                  </span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

function RightNowSkeleton() {
  const t = useTranslations('dashboard.now');
  return (
    <Card title={t('title')} aria-label={t('title')}>
      <div role="status" aria-label={t('loading')} className="flex flex-col gap-16">
        <Skeleton className="h-8 w-full" />
        <div className="grid grid-cols-2 gap-16">
          {[0, 1, 2, 3].map((cell) => (
            <div key={cell} className="flex flex-col gap-6">
              <Skeleton className="h-12 w-1/2" />
              <Skeleton className="h-28 w-1/3" />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function ThisWeek({
  weekStart,
  overview,
  loading,
  error,
  onRetry,
}: {
  weekStart: string;
  overview: WeekReviewOverview | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations('dashboard.week');
  const tFigures = useTranslations('hours.overview');
  const rule = useOvertimeRule();
  const day = useDayFormat();
  const { duration, signed } = useDurationFormat();
  const o = overview;
  return (
    <Card
      title={t('title', { week: getISOWeek(toDate(weekStart)) })}
      aria-label={t('title', { week: getISOWeek(toDate(weekStart)) })}
      description={day.span(weekStart, addDaysIso(weekStart, 6))}
      actions={<HeaderLink href={'/working-hours' as Route}>{t('open')}</HeaderLink>}
      flush
    >
      {error ? (
        <ErrorState error={error} title={t('failed')} onRetry={onRetry} />
      ) : (
        <dl className="grid divide-admin-border-default max-tablet:divide-y tablet:grid-cols-3 tablet:divide-x">
          <Figure
            label={t('worked')}
            value={o ? duration(o.workedMinutes) : ''}
            target={o ? tFigures('ofTarget', { target: duration(o.targetMinutes) }) : undefined}
            meter={o ? progressRatio(o.workedMinutes, o.targetMinutes) : undefined}
            caption={o ? (o.weekComplete ? t('complete') : t('running')) : undefined}
            loading={loading}
          />
          <Figure
            label={t('missing')}
            value={o ? duration(o.missingMinutes) : ''}
            tone={o && o.missingMinutes > 0 ? 'danger' : undefined}
            caption={o ? tFigures('incompleteDays', { count: o.incompleteDays }) : undefined}
            loading={loading}
          />
          <Figure
            label={tFigures('overtime')}
            value={o ? signed(o.overtimeMinutes) : ''}
            caption={o ? tFigures('overtimeCaption', { count: o.employeesWithOvertime, rule }) : undefined}
            loading={loading}
          />
        </dl>
      )}
    </Card>
  );
}

function HeaderLink({ href, children }: { href: Route; children: ReactNode }) {
  return (
    <Button asChild size="small" variant="ghost">
      <Link href={href}>
        {children}
        <ArrowRight strokeWidth={1.75} />
      </Link>
    </Button>
  );
}
