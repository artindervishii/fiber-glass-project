'use client';

import { Archive, Ban, Check, CircleX, Clock, Loader } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { StatusMark, type StatusTone } from '@/components/feedback/StatusBadge';
import type { LucideIcon } from 'lucide-react';
import type {
  ApprovalWeek,
  ExportStatus,
  ReportColumn,
  ReportFormat,
  ReportKey,
  ReportParameters,
} from './api';
import { useFormat } from './format';
import { useTeams } from './lookups';
import { weekRuns } from './reportView';

/*
 * The words and number formats of the report screens: report names, column headers, the status words inside
 * cells, and the period and filters of a run. Figures are shown as the backend sends them.
 */

/** Column values the backend writes as enum names, by the message group that names them. */
const VALUE_GROUPS: Record<string, string> = {
  dayType: 'dayType',
  approvalStatus: 'approval',
  statuses: 'marks',
  flags: 'marks',
  status: 'status',
  leaveStatus: 'status',
  type: 'leaveType',
  leaveType: 'leaveType',
  absence: 'absence',
  startLocationStatus: 'location',
  stopLocationStatus: 'location',
};

/** Columns whose cells hold a list of enum names, comma-separated. */
const LIST_COLUMNS = new Set(['statuses', 'flags']);

/** "5,129:35" for a total of minutes: the hours grouped like any number. */
export function useTotalDuration(): (minutes: number) => string {
  const format = useFormat();
  return useCallback(
    (minutes: number) => {
      const sign = minutes < 0 ? '−' : '';
      const absolute = Math.abs(Math.round(minutes));
      return `${sign}${format.number(Math.floor(absolute / 60))}:${String(absolute % 60).padStart(2, '0')}`;
    },
    [format],
  );
}

export function useReportText() {
  const t = useTranslations('reports');
  const format = useFormat();
  const totalDuration = useTotalDuration();

  return useMemo(() => {
    // Column keys and cell values come from the backend and may be newer than the translations: looked up by
    // name, with the backend's own word as the fallback.
    const lookup = t as unknown as { (key: string): string; has: (key: string) => boolean };
    const valueLabel = (group: string, value: string) => {
      const key = `values.${group}.${value}`;
      return lookup.has(key) ? lookup(key) : value;
    };
    const column = (key: string) => (lookup.has(`columns.${key}`) ? lookup(`columns.${key}`) : key);
    /** A cell as text: minutes as h:mm, days and numbers grouped, days and times in the reader's language. */
    const cell = (definition: ReportColumn, value: unknown): string => {
      if (value === null || value === undefined || value === '') return '';
      switch (definition.type) {
        case 'MINUTES':
          return typeof value === 'number' ? totalDuration(value) : String(value);
        case 'DAYS':
        case 'NUMBER':
          return typeof value === 'number' ? format.number(value) : String(value);
        case 'BOOLEAN':
          return value === true ? t('values.yes') : value === false ? t('values.no') : String(value);
        case 'DATE':
          return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
            ? format.date(value)
            : String(value);
        case 'DATETIME': {
          // The backend writes local wall-clock time in the row's time zone: "2026-11-27 07:05".
          const match =
            typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(value) : null;
          return match?.[1] && match[2]
            ? t('format.dayAndTime', { day: format.day(match[1]), time: match[2] })
            : String(value);
        }
        default: {
          const group = VALUE_GROUPS[definition.key];
          if (!group || typeof value !== 'string') return String(value);
          if (LIST_COLUMNS.has(definition.key)) {
            return value
              .split(',')
              .map((part) => part.trim())
              .filter(Boolean)
              .map((part) => valueLabel(group, part))
              .join(', ');
          }
          return valueLabel(group, value);
        }
      }
    };
    return {
      name: (key: ReportKey) => t(`catalog.${key}.name`),
      description: (key: ReportKey) => t(`catalog.${key}.description`),
      use: (key: ReportKey) => t(`catalog.${key}.use`),
      column,
      cell,
      formatName: (value: ReportFormat) => t(`formats.${value}.name`),
      /** One line on what the file looks like; documents per employee differ. */
      formatHint: (value: ReportFormat, report: ReportKey) =>
        report === 'MONTHLY_TIMESHEETS' && value !== 'CSV'
          ? t(`formats.${value}.perEmployee`)
          : t(`formats.${value}.hint`),
      approval: (value: string) => valueLabel('approvalOption', value),
      valueLabel,
    };
  }, [format, t, totalDuration]);
}

/** "Week 48", "Weeks 45 – 47", "Weeks 44, 46 – 47". */
export function useWeeksLabel(): (weeks: readonly ApprovalWeek[]) => string {
  const t = useTranslations('reports.weeks');
  return useCallback(
    (weeks) => {
      const runs = weekRuns(weeks)
        .map(([first, last]) => (first === last ? String(first) : `${first} – ${last}`))
        .join(', ');
      return t('label', { count: weeks.length, weeks: runs });
    },
    [t],
  );
}

/** The period of a run: a day range, a year, or every day. */
export function usePeriodText(): (parameters: ReportParameters) => string {
  const t = useTranslations('reports');
  const format = useFormat();
  return useCallback(
    (parameters) => {
      if (parameters.from && parameters.to) return format.range(parameters.from, parameters.to);
      if (parameters.year !== undefined) return t('period.year', { year: String(parameters.year) });
      return t('period.any');
    },
    [format, t],
  );
}

/** The filters of a run, in a few words ("Approved only · Crew 4"); "All you may see" without any. */
export function useFiltersText(): (parameters: ReportParameters) => string {
  const t = useTranslations('reports');
  const text = useReportText();
  const teams = useTeams();
  return useCallback(
    (parameters) => {
      const parts: string[] = [];
      if (parameters.approval) parts.push(text.approval(parameters.approval));
      if (parameters.teamId) {
        parts.push(
          teams.data?.items.find((team) => team.id === parameters.teamId)?.name ?? t('filters.oneTeam'),
        );
      }
      if (parameters.employeeId) parts.push(t('filters.oneEmployee'));
      if (parameters.projectId) parts.push(t('filters.oneProject'));
      if (parameters.leaveType) parts.push(text.valueLabel('leaveType', parameters.leaveType));
      if (parameters.leaveStatus) parts.push(text.valueLabel('status', parameters.leaveStatus));
      if (parameters.active === true) parts.push(t('filters.activeOnly'));
      if (parameters.active === false) parts.push(t('filters.inactiveOnly'));
      if (parameters.search) parts.push(t('filters.search', { search: parameters.search }));
      return parts.length > 0 ? parts.join(' · ') : t('filters.everything');
    },
    [t, teams.data, text],
  );
}

const EXPORT_STATUS: Record<ExportStatus, { tone: StatusTone; icon?: LucideIcon; hollow?: boolean }> = {
  QUEUED: { tone: 'neutral', icon: Clock },
  RUNNING: { tone: 'info', icon: Loader },
  READY: { tone: 'success', icon: Check },
  FAILED: { tone: 'danger', icon: CircleX },
  EXPIRED: { tone: 'neutral', icon: Archive },
  CANCELLED: { tone: 'neutral', icon: Ban },
};

export function ExportStatusMark({ status }: { status: ExportStatus }) {
  const t = useTranslations('reports.exportStatus');
  const style = EXPORT_STATUS[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon} hollow={style.hollow}>
      {t(status)}
    </StatusMark>
  );
}
