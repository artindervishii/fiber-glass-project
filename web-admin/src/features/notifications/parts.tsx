'use client';

import { BellRing, CheckCheck, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback } from 'react';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { Badge, type BadgeTone, StatusMark, type StatusTone } from '@/components/feedback/StatusBadge';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import type { Announcement, AnnouncementPriority, RecipientStatus } from './api';

const PRIORITY_TONE: Record<AnnouncementPriority, BadgeTone> = {
  NORMAL: 'neutral',
  IMPORTANT: 'warning',
  URGENT: 'danger',
};

export function PriorityBadge({ priority }: { priority: AnnouncementPriority }) {
  const t = useTranslations('notifications.priority');
  return <Badge tone={PRIORITY_TONE[priority]}>{t(priority)}</Badge>;
}

const RECIPIENT_STYLE: Record<
  RecipientStatus,
  { tone: StatusTone; icon?: typeof CheckCheck; hollow?: boolean }
> = {
  CONFIRMED: { tone: 'success', icon: CheckCheck },
  READ: { tone: 'success' },
  DELIVERED: { tone: 'neutral' },
  WAITING: { tone: 'neutral', icon: RefreshCw },
};

export function RecipientStatusMark({ status }: { status: RecipientStatus }) {
  const t = useTranslations('notifications.recipients.status');
  const style = RECIPIENT_STYLE[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon} hollow={style.hollow}>
      {t(status)}
    </StatusMark>
  );
}

/** "All employees", "Crew 1, Crew 2", "Agim Shala" or "3 employees". */
export function useAudienceText() {
  const t = useTranslations('notifications.audience');
  return useCallback(
    (announcement: Pick<Announcement, 'audience' | 'teams' | 'employees'>): string => {
      if (announcement.audience === 'ALL') return t('all');
      if (announcement.audience === 'TEAMS') {
        return announcement.teams.length === 0
          ? t('noTeams')
          : announcement.teams.map((team) => team.name).join(', ');
      }
      const [first] = announcement.employees;
      if (announcement.employees.length === 1 && first) return first.displayName;
      return announcement.employees.length === 0
        ? t('noEmployees')
        : t('employees', { count: announcement.employees.length });
    },
    [t],
  );
}

/** How the priority reaches the phone, as the compose screen explains it. */
export function useDeliveryText() {
  const t = useTranslations('notifications.priorityHint');
  return useCallback((priority: AnnouncementPriority) => t(priority), [t]);
}

/**
 * A two-column section of the compose form: title and explanation on the left (above on narrow screens), the
 * fields on the right.
 */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card as="section">
      <div className="grid gap-16 desktop:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] desktop:gap-24">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="fga-heading-section text-text-primary">{title}</h2>
          <p className="fga-caption text-admin-text-tertiary">{description}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-16">{children}</div>
      </div>
    </Card>
  );
}

/** The reminder line under a sent announcement's header. */
export function ReminderNote({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-4">
      <BellRing aria-hidden className="size-12" strokeWidth={1.75} />
      {children}
    </span>
  );
}

/** A refused action: what went wrong, that nothing changed, and the problem reference for support. */
export function FailureBanner({ title, error }: { title: string; error: unknown }) {
  const t = useTranslations('common');
  const message = useErrorMessage();
  const reference = error instanceof ApiError ? error.reference : undefined;
  return (
    <Banner tone="danger" title={title}>
      {message(error)} {t('states.nothingChanged')}
      {reference ? <> {t('errorDetails.reference', { reference })}</> : null}
    </Banner>
  );
}
