'use client';

import { ChevronRight, FileCheck, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTimeZone, useTranslations } from 'next-intl';
import type { components } from '@/api/schema';
import { Card } from '@/components/data/Card';
import { addDaysIso, todayIn } from '@/components/date/dates';
import { cn } from '@/lib/cn';
import { siteReportRoutes } from './api';
import { mondayOf } from './view';

/** `GET /dashboard/overview` → `siteReports`, present when the caller holds `sitereports.read`. */
export type DashboardSiteReports = components['schemas']['DashboardSiteReports'];

interface Row {
  key: 'missing' | 'submitted';
  href: Route;
  icon: LucideIcon;
  /** Amber only for reports that are missing: the one accent of the card. */
  attention: boolean;
  label: string;
  hint: string;
}

/**
 * Dashboard home: job sites that had crew yesterday but no submitted report (opens the coverage week with
 * yesterday in it) and the reports submitted today (opens the submitted reports). Both counts are the
 * backend's, by the company's calendar day.
 */
export function SiteReportsHomeCard({ siteReports }: { siteReports: DashboardSiteReports }) {
  const t = useTranslations('siteReports.home');
  const zone = useTimeZone() ?? 'Europe/Berlin';
  const today = todayIn(zone);
  const yesterdayWeek = mondayOf(addDaysIso(today, -1));
  const { missingYesterday: missing, submittedToday: submitted } = siteReports;
  const rows: Row[] = [
    {
      key: 'missing',
      // Coverage opens on this week by itself; on a Monday yesterday is in the week before.
      href: siteReportRoutes.coverage(yesterdayWeek === mondayOf(today) ? undefined : yesterdayWeek),
      icon: TriangleAlert,
      attention: missing > 0,
      label: t('missing', { count: missing }),
      hint: t('missingHint'),
    },
    {
      key: 'submitted',
      href: siteReportRoutes.list({ status: 'SUBMITTED' }),
      icon: FileCheck,
      attention: false,
      label: t('submitted', { count: submitted }),
      hint: t('submittedHint'),
    },
  ];
  return (
    <Card title={t('title')} aria-label={t('title')} flush>
      <ul className="divide-y divide-admin-border-default">
        {rows.map(({ key, href, icon: Icon, attention, label, hint }) => (
          <li key={key}>
            <Link
              href={href}
              className={cn(
                'flex min-h-56 items-center gap-12 px-16 py-8 transition-colors duration-150 outline-none',
                'hover:bg-admin-surface-subtle focus-visible:bg-admin-surface-subtle',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
              )}
            >
              <Icon
                aria-hidden
                strokeWidth={1.75}
                className={cn(
                  'size-16 shrink-0',
                  attention ? 'text-status-warning-text' : 'text-admin-text-tertiary',
                )}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="fga-body-strong text-text-primary tabular-nums">{label}</span>
                <span className="fga-caption text-admin-text-tertiary">{hint}</span>
              </span>
              <ChevronRight
                aria-hidden
                className="size-16 shrink-0 text-admin-text-tertiary"
                strokeWidth={1.75}
              />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
