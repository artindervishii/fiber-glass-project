'use client';

import { useFormatter, useNow, useTimeZone, useTranslations } from 'next-intl';
import { todayIn } from '@/components/date/dates';
import type { Alert } from './api';

type CodeGroup = 'leaveType' | 'correctionReason' | 'reopenReason' | 'report';

const NOON = 'T12:00:00Z';
/** Calendar dates are shown as they are, whatever the reader's time zone. */
const dateOnly = { timeZone: 'UTC' } as const;

/** What a site report flagged; the params carry each as the text "true" or "false". */
function siteReportProblems(obstructions: string | undefined, incidents: string | undefined) {
  if (obstructions === 'true' && incidents === 'true') return 'BOTH';
  if (obstructions === 'true') return 'OBSTRUCTION';
  if (incidents === 'true') return 'INCIDENT';
  return 'NONE';
}

/** Title and detail line of an alert in the reader's language, from its type and params. */
export function useAlertText() {
  const t = useTranslations('alerts');
  const format = useFormatter();

  const day = (iso: string | undefined) =>
    iso
      ? format.dateTime(new Date(iso + NOON), {
          ...dateOnly,
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        })
      : '';
  /** Backend codes arrive as plain strings; one this dashboard doesn't know yet shows the group's OTHER text. */
  const label = (group: CodeGroup, value: string | undefined) => {
    const key = `${group}.${value ?? 'OTHER'}` as `${CodeGroup}.OTHER`;
    return t(t.has(key) ? key : `${group}.OTHER`);
  };

  return (alert: Alert): { title: string; detail: string } => {
    const p = alert.params;
    const name = alert.employee?.displayName ?? '';
    const title = t(`title.${alert.type}`, { name });
    switch (alert.type) {
      case 'LEAVE_REQUEST_SUBMITTED': {
        const range =
          p.startDate && p.endDate
            ? format.dateTimeRange(new Date(p.startDate + NOON), new Date(p.endDate + NOON), {
                ...dateOnly,
                day: 'numeric',
                month: 'short',
              })
            : '';
        return {
          title,
          detail: t('detail.leave', {
            type: label('leaveType', p.leaveType),
            range,
            days: Number(p.workingDays ?? 0),
          }),
        };
      }
      case 'CORRECTION_SUBMITTED':
        return {
          title,
          detail: t('detail.correction', {
            date: day(p.date),
            reason: label('correctionReason', p.reason),
          }),
        };
      case 'ATTENDANCE_NEEDS_REVIEW':
        return { title, detail: t('detail.needsReview') };
      case 'SYNC_PROBLEM':
        return { title, detail: t('detail.sync', { count: Number(p.count ?? 1) }) };
      case 'MISSED_CLOCK_OUT':
        return { title, detail: t('detail.missedClockOut', { date: day(p.date) }) };
      case 'WEEK_REOPENED':
        return {
          title,
          detail: t('detail.weekReopened', {
            date: day(p.weekStart),
            reason: label('reopenReason', p.reason),
          }),
        };
      case 'REPORT_EXPORT_READY':
        return {
          title,
          detail: t('detail.exportReady', { report: label('report', p.report) }),
        };
      case 'REPORT_EXPORT_FAILED':
        return {
          title,
          detail: t('detail.exportFailed', { report: label('report', p.report) }),
        };
      case 'QUALIFICATION_EXPIRING':
        return {
          title,
          detail: t('detail.qualificationExpiring', { type: p.typeName ?? '', date: day(p.expiresOn) }),
        };
      case 'QUALIFICATION_EXPIRED':
        return {
          title,
          detail: t('detail.qualificationExpired', { type: p.typeName ?? '', date: day(p.expiresOn) }),
        };
      case 'BRIEFING_OVERDUE':
        return {
          title,
          detail: t('detail.briefingOverdue', {
            title: p.title ?? '',
            date: day(p.dueOn),
            count: Number(p.count ?? 0),
          }),
        };
      case 'SITE_REPORT_ISSUES':
        return {
          title,
          detail: t('detail.siteReportIssues', {
            site: p.jobSiteName ?? '',
            date: day(p.date),
            problems: t(`siteReportProblem.${siteReportProblems(p.obstructions, p.incidents)}`),
          }),
        };
    }
  };
}

/** "Today, 07:18", "Yesterday, 16:48", or the date and time, in the reader's time zone. */
export function useAlertTime() {
  const t = useTranslations('alerts');
  const format = useFormatter();
  const timeZone = useTimeZone() ?? 'UTC';
  const now = useNow({ updateInterval: 60_000 });
  return (instant: string) => {
    const at = new Date(instant);
    const time = format.dateTime(at, { hour: '2-digit', minute: '2-digit' });
    const day = todayIn(timeZone, at);
    const today = todayIn(timeZone, now);
    const yesterday = todayIn(timeZone, new Date(now.getTime() - 86_400_000));
    if (day === today) return t('today', { time });
    if (day === yesterday) return t('yesterday', { time });
    return format.dateTime(at, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
}
