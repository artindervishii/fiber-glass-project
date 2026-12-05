import {
  Check,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  Clock,
  type LucideIcon,
  Snowflake,
  Sun,
  TriangleAlert,
} from 'lucide-react';
import { addDaysIso, type IsoDate, isIsoDate } from '@/components/date/dates';
import type { StatusTone } from '@/components/feedback/StatusBadge';
import type { SiteReportCoverageDay, SiteReportResponse, SiteReportStatus, WeatherCondition } from './api';

/*
 * How the site report pages show what the backend returns: status and coverage markers, weather icons and the
 * weeks of the coverage grid. Nothing here adds up hours or crew; those come from the backend.
 */

export interface Marker {
  tone: StatusTone;
  icon?: LucideIcon;
  hollow?: boolean;
}

/** Draft is unsettled (a ring), Submitted is done (a check). */
export const REPORT_STATUS_MARKER: Record<SiteReportStatus, Marker> = {
  DRAFT: { tone: 'neutral', hollow: true },
  SUBMITTED: { tone: 'success', icon: Check },
};

/**
 * A day of a job site in the coverage grid:
 * - SUBMITTED / DRAFT: the report's status;
 * - MISSING: crew worked on a past day and no report exists;
 * - DUE: crew is working today and no report exists yet (it is written at the end of the day);
 * - EMPTY: neither crew nor report.
 */
export type CoverageState = SiteReportStatus | 'MISSING' | 'DUE' | 'EMPTY';

export function coverageState(day: SiteReportCoverageDay | undefined, today: IsoDate): CoverageState {
  if (!day) return 'EMPTY';
  if (day.status && day.reportId) return day.status;
  if (day.crewCount > 0) return day.date >= today ? 'DUE' : 'MISSING';
  return 'EMPTY';
}

export const COVERAGE_MARKER: Record<Exclude<CoverageState, 'EMPTY'>, Marker> = {
  ...REPORT_STATUS_MARKER,
  MISSING: { tone: 'warning', icon: TriangleAlert },
  DUE: { tone: 'neutral', icon: Clock },
};

export const WEATHER_ICON: Record<WeatherCondition, LucideIcon> = {
  SUNNY: Sun,
  CLOUDY: Cloud,
  RAIN: CloudRain,
  HEAVY_RAIN: CloudRainWind,
  SNOW: CloudSnow,
  FROST: Snowflake,
  STORM: CloudLightning,
  FOG: CloudFog,
};

/** The Monday of the ISO week a day falls in. */
export function mondayOf(iso: IsoDate): IsoDate {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDaysIso(iso, -((weekday + 6) % 7));
}

export type CoverageSpan = 7 | 14;

/** The days the coverage grid shows: the week of `week` (any day of it), or that week and the next. */
export function coveragePeriod(week: IsoDate, span: CoverageSpan): { from: IsoDate; to: IsoDate } {
  const from = mondayOf(week);
  return { from, to: addDaysIso(from, span - 1) };
}

/** Reads `?week=` (any day; it becomes that week's Monday); this week when missing or not a date. */
export function weekParam(value: string | undefined, today: IsoDate): IsoDate {
  return mondayOf(value && isIsoDate(value) ? value : today);
}

/** A line of a report's header: who submitted or reopened it, and when. */
export interface HistoryLine {
  kind: 'SUBMITTED' | 'SUBMITTED_AGAIN' | 'REOPENED';
  name: string;
  at: string;
}

/**
 * The report's last submission and last reopening, oldest first. The backend keeps the latest of each, so a
 * submission after the reopening is the report sent in again; one before it is the submission that was reopened.
 */
export function reportHistory(
  report: Pick<SiteReportResponse, 'submittedBy' | 'submittedAt' | 'reopenedBy' | 'reopenedAt'>,
): HistoryLine[] {
  const { submittedBy, submittedAt, reopenedBy, reopenedAt } = report;
  const lines: HistoryLine[] = [];
  const reopened = reopenedBy && reopenedAt ? Date.parse(reopenedAt) : undefined;
  if (submittedBy && submittedAt) {
    const again = reopened !== undefined && Date.parse(submittedAt) > reopened;
    lines.push({
      kind: again ? 'SUBMITTED_AGAIN' : 'SUBMITTED',
      name: submittedBy.displayName,
      at: submittedAt,
    });
  }
  if (reopenedBy && reopenedAt) {
    lines.push({ kind: 'REOPENED', name: reopenedBy.displayName, at: reopenedAt });
  }
  return lines.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
