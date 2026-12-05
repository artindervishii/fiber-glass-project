'use client';

import { Archive, Check, CircleAlert, PenLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { StatusMark, type StatusTone } from '@/components/feedback/StatusBadge';
import { useEmployeeCount } from '@/features/employees/api';
import { useTeams } from '@/features/reports/lookups';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import type { BriefingAudienceType, BriefingRecipientStatus, BriefingStatus } from './api';
import { confirmedRatio, contentBlocks } from './briefingView';

const STATUS_STYLE: Record<BriefingStatus, { tone: StatusTone; icon?: typeof Check; hollow?: boolean }> = {
  DRAFT: { tone: 'neutral', icon: PenLine },
  PUBLISHED: { tone: 'success' },
  ARCHIVED: { tone: 'neutral', icon: Archive },
};

export function BriefingStatusMark({ status }: { status: BriefingStatus }) {
  const t = useTranslations('briefings.status');
  const style = STATUS_STYLE[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon} hollow={style.hollow}>
      {t(status)}
    </StatusMark>
  );
}

/** A recipient's status; past the due date a pending one says "Overdue" in red. */
export function RecipientStatusMark({
  status,
  overdue,
}: {
  status: BriefingRecipientStatus;
  overdue: boolean;
}) {
  const t = useTranslations('briefings.recipients.status');
  if (status === 'CONFIRMED') {
    return (
      <StatusMark tone="success" icon={Check}>
        {t('CONFIRMED')}
      </StatusMark>
    );
  }
  return overdue ? (
    <StatusMark tone="danger" icon={CircleAlert}>
      {t('OVERDUE')}
    </StatusMark>
  ) : (
    <StatusMark tone="warning">{t('PENDING')}</StatusMark>
  );
}

/** "41 of 48" over a thin bar, both from the backend's counts. */
export function ProgressMeter({
  confirmed,
  recipients,
  label,
  className,
}: {
  confirmed: number;
  recipients: number;
  label: string;
  className?: string;
}) {
  const t = useTranslations('briefings');
  const text = t('ofTotal', { count: confirmed, total: recipients });
  return (
    <span className={cn('flex min-w-24 flex-col gap-4', className)}>
      <span className="whitespace-nowrap tabular-nums">{text}</span>
      <span
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={recipients}
        aria-valuenow={confirmed}
        aria-valuetext={text}
        className="h-4 w-full overflow-hidden rounded-full bg-surface-sunken"
      >
        <span
          className="block h-full rounded-full bg-action-primary"
          style={{ width: `${confirmedRatio(confirmed, recipients) * 100}%` }}
        />
      </span>
    </span>
  );
}

/** The briefing's text as the app shows it: paragraphs and bulleted lists, as plain text. */
export function BriefingContent({ content, placeholder }: { content: string; placeholder?: string }) {
  const blocks = contentBlocks(content);
  if (blocks.length === 0) {
    return placeholder ? <p className="fga-body-default text-admin-text-tertiary">{placeholder}</p> : null;
  }
  return (
    <div className="flex flex-col gap-12 fga-body-default break-words text-text-primary">
      {blocks.map((block, index) =>
        block.kind === 'paragraph' ? (
          <p key={index} className="whitespace-pre-line">
            {block.text}
          </p>
        ) : (
          <ul key={index} className="flex list-disc flex-col gap-4 pl-20">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/**
 * How many people an audience reaches now, as far as the dashboard can tell before publishing: every active
 * employee, the members of the chosen teams, or the chosen employees. Publishing resolves it on the server.
 */
export function useAudienceEstimate(
  audience: BriefingAudienceType,
  teamIds: readonly string[],
  employeeCount: number,
): number | undefined {
  const can = useCan();
  const all = useEmployeeCount(true, audience === 'ALL' && can('employees.read', 'TEAM'));
  const teams = useTeams();
  if (audience === 'ALL') return all.data;
  if (audience === 'EMPLOYEES') return employeeCount;
  if (!teams.data) return undefined;
  const chosen = new Set(teamIds);
  return teams.data.items
    .filter((team) => chosen.has(team.id))
    .reduce((sum, team) => sum + team.memberCount, 0);
}
