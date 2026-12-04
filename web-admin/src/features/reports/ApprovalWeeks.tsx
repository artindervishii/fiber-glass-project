'use client';

import { useTranslations } from 'next-intl';
import { Banner } from '@/components/feedback/Banner';
import { RadioGroup } from '@/components/form/Choice';
import type { ApprovalWeek, ApprovalWeeks, ReportApproval } from './api';
import { useFormat } from './format';
import { useWeeksLabel } from './reportText';
import { APPROVALS, approvalNotice, weekNumber } from './reportView';

/*
 * The approval option of monthly timesheets and payroll preparation, with what the backend says about each week
 * of the period: which weeks are approved and which ones the chosen option leaves out.
 */

export function ApprovalOptions({
  value,
  onChange,
  weeks,
}: {
  value: ReportApproval | undefined;
  onChange: (value: ReportApproval) => void;
  /** The backend's weeks for the current settings; absent while they load or when the period is not set. */
  weeks: ApprovalWeeks | undefined;
}) {
  const t = useTranslations('reports.approval');
  const weeksLabel = useWeeksLabel();
  const notice = weeks ? approvalNotice(weeks) : undefined;

  const caption: Record<ReportApproval, string> = {
    APPROVED_ONLY: !notice
      ? t('APPROVED_ONLY.hint')
      : notice.approved.length > 0
        ? t('APPROVED_ONLY.weeks', {
            weeks: weeksLabel(notice.approved),
            count: weeks?.approvedTimesheets ?? 0,
          })
        : t('APPROVED_ONLY.none'),
    APPROVED_AND_WAITING:
      notice && notice.running.length > 0
        ? t('APPROVED_AND_WAITING.running', {
            weeks: weeksLabel(notice.running),
            count: notice.running.length,
          })
        : t('APPROVED_AND_WAITING.hint'),
    ALL_RECORDED: t('ALL_RECORDED.hint'),
  };

  return (
    <RadioGroup
      aria-label={t('label')}
      value={value}
      onValueChange={onChange}
      options={APPROVALS.map((option) => ({
        value: option,
        label: (
          <span className="flex flex-col">
            <span>{t(`${option}.label`)}</span>
            <span className="fga-caption text-admin-text-tertiary">{caption[option]}</span>
          </span>
        ),
      }))}
    />
  );
}

/** The weeks the chosen option leaves out, each with the backend's reason; nothing when every week is in. */
export function WeekNotice({
  weeks,
  tone = 'warning',
  className,
}: {
  weeks: ApprovalWeeks;
  tone?: 'warning' | 'info';
  className?: string;
}) {
  const t = useTranslations('reports.weekNotice');
  const weeksLabel = useWeeksLabel();
  const { missing } = approvalNotice(weeks);
  if (missing.length === 0) return null;
  const first = missing[0];
  const title =
    missing.length === 1 && first
      ? t('oneTitle', { week: weekNumber(first.week) })
      : t('manyTitle', { weeks: weeksLabel(missing) });
  return (
    <Banner tone={tone} title={title} className={className}>
      <ul className="flex flex-col">
        {missing.map((week) => (
          <WeekLine key={week.week} week={week} />
        ))}
      </ul>
      {weeks.approval === 'ALL_RECORDED' ? null : <p>{t('advice')}</p>}
    </Banner>
  );
}

function WeekLine({ week }: { week: ApprovalWeek }) {
  const t = useTranslations('reports.weekNotice');
  const format = useFormat();
  const reason = !week.ended
    ? t('running')
    : week.inclusion === 'PARTLY_INCLUDED'
      ? t('partly', { count: week.includedTimesheets, total: week.timesheets })
      : week.status === 'PARTLY_APPROVED'
        ? t('partlyApproved', { count: week.approved, total: week.timesheets })
        : t('notApproved');
  return (
    <li className="tabular-nums">
      {t('line', { week: weekNumber(week.week), range: format.range(week.from, week.to), reason })}
    </li>
  );
}
