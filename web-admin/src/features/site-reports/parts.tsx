'use client';

import { OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useId } from 'react';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { cn } from '@/lib/cn';
import type { SiteReportStatus, SiteReportWeather } from './types';
import { REPORT_STATUS_MARKER, WEATHER_ICON } from './view';

/** Draft or Submitted: a ring or a check plus the label. */
export function ReportStatus({ status, className }: { status: SiteReportStatus; className?: string }) {
  const t = useTranslations('siteReports.status');
  const marker = REPORT_STATUS_MARKER[status];
  return (
    <StatusMark tone={marker.tone} icon={marker.icon} hollow={marker.hollow} className={className}>
      {t(status)}
    </StatusMark>
  );
}

/** "Rain · 6 °C" with the condition's icon. */
export function WeatherLabel({ weather, className }: { weather: SiteReportWeather; className?: string }) {
  const t = useTranslations('siteReports.weather');
  const format = useFormatter();
  const Icon = WEATHER_ICON[weather.condition];
  return (
    <span className={cn('inline-flex items-center gap-6 text-text-primary', className)}>
      <Icon aria-hidden className="size-16 shrink-0 text-admin-text-secondary" strokeWidth={1.75} />
      <span>
        {t(weather.condition)}
        {weather.temperatureC !== undefined ? (
          <span className="text-admin-text-secondary tabular-nums">
            {' · '}
            {t('temperature', { value: format.number(weather.temperatureC, { maximumFractionDigits: 1 }) })}
          </span>
        ) : null}
      </span>
    </span>
  );
}

const ISSUE: Record<'obstructions' | 'incidents', { icon: LucideIcon; text: string }> = {
  obstructions: { icon: TriangleAlert, text: 'text-status-warning-text' },
  incidents: { icon: OctagonAlert, text: 'text-status-danger-text' },
};

/** "Obstruction" in amber or "Incident" in red: always an icon and a label. */
export function IssueFlag({ kind }: { kind: 'obstructions' | 'incidents' }) {
  const t = useTranslations('siteReports.flags');
  const { icon: Icon, text } = ISSUE[kind];
  return (
    <span className={cn('inline-flex items-center gap-4 fga-label whitespace-nowrap', text)}>
      <Icon aria-hidden className="size-12 shrink-0" strokeWidth={2.25} />
      {t(kind)}
    </span>
  );
}

const CALLOUT = {
  obstructions: 'border-status-warning/40 bg-status-warning-subtle',
  incidents: 'border-status-danger/30 bg-status-danger-subtle',
} as const;

/** An obstruction or incident report: tinted block, icon and heading in the semantic colour, the text below. */
export function IssueCallout({
  kind,
  title,
  children,
}: {
  kind: 'obstructions' | 'incidents';
  title: string;
  children: ReactNode;
}) {
  const headingId = useId();
  const { icon: Icon, text } = ISSUE[kind];
  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex gap-12 rounded-card border px-16 py-12', CALLOUT[kind])}
    >
      <Icon aria-hidden className={cn('mt-2 size-16 shrink-0', text)} strokeWidth={2} />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <h2 id={headingId} className={cn('fga-heading-card', text)}>
          {title}
        </h2>
        <p className="fga-body-default break-words whitespace-pre-line text-text-primary">{children}</p>
      </div>
    </section>
  );
}
