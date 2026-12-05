'use client';

import { CircleX, ChevronRight, Clock, ClipboardCheck } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Card } from '@/components/data/Card';
import { briefingRoutes } from '@/features/briefings/routes';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { qualificationRoutes } from './routes';

/**
 * `GET /dashboard/overview` → `compliance` from the phase-4 contract, present when the caller may read
 * qualifications or briefings of others. The backend adds it with its scheduled jobs; until then the card stays
 * hidden.
 */
export interface DashboardCompliance {
  qualificationsExpiringSoon: number;
  qualificationsExpired: number;
  briefingsOverdueRecipients: number;
  briefingsOpen: number;
}

/** The overview's compliance figures, when the backend sent them. */
export function complianceOf(overview: object | undefined): DashboardCompliance | undefined {
  if (!overview || !('compliance' in overview)) return undefined;
  const compliance = (overview as { compliance?: DashboardCompliance }).compliance;
  return compliance ?? undefined;
}

interface Row {
  key: 'expiring' | 'expired' | 'overdue';
  href: Route;
  icon: ReactNode;
  tone: 'danger' | 'warning' | 'neutral';
  label: string;
  hint: string;
}

const TONES: Record<Row['tone'], string> = {
  danger: 'text-status-danger-text',
  warning: 'text-status-warning-text',
  neutral: 'text-admin-text-tertiary',
};

/**
 * Dashboard home: qualifications expiring soon and expired, and safety briefing confirmations past their due
 * date, each a link to the page filtered to them. The counts are the backend's, in the account's scope.
 */
export function ComplianceCard({ compliance }: { compliance: DashboardCompliance }) {
  const t = useTranslations('qualifications.home');
  const can = useCan();
  const qualifications = can('qualifications.read', 'TEAM') || can('qualifications.manage');
  const briefings = can('briefings.read', 'TEAM') || can('briefings.manage');
  const rows: Row[] = [];
  if (qualifications) {
    rows.push(
      {
        key: 'expired',
        href: qualificationRoutes.overview({ status: 'EXPIRED' }),
        icon: <CircleX strokeWidth={1.75} />,
        tone: compliance.qualificationsExpired > 0 ? 'danger' : 'neutral',
        label: t('expired', { count: compliance.qualificationsExpired }),
        hint: t('expiredHint'),
      },
      {
        key: 'expiring',
        href: qualificationRoutes.overview({ status: 'EXPIRING_SOON' }),
        icon: <Clock strokeWidth={1.75} />,
        tone: compliance.qualificationsExpiringSoon > 0 ? 'warning' : 'neutral',
        label: t('expiring', { count: compliance.qualificationsExpiringSoon }),
        hint: t('expiringHint'),
      },
    );
  }
  if (briefings) {
    rows.push({
      key: 'overdue',
      href: briefingRoutes.list({ overdue: compliance.briefingsOverdueRecipients > 0 }),
      icon: <ClipboardCheck strokeWidth={1.75} />,
      tone: compliance.briefingsOverdueRecipients > 0 ? 'warning' : 'neutral',
      label: t('overdue', { count: compliance.briefingsOverdueRecipients }),
      hint: t('openBriefings', { count: compliance.briefingsOpen }),
    });
  }
  if (rows.length === 0) return null;
  return (
    <Card title={t('title')} aria-label={t('title')} flush>
      <ul className="divide-y divide-admin-border-default">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              href={row.href}
              className={cn(
                'flex min-h-56 items-center gap-12 px-16 py-8 transition-colors duration-150 outline-none',
                'hover:bg-admin-surface-subtle focus-visible:bg-admin-surface-subtle',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus focus-visible:outline-solid',
              )}
            >
              <span aria-hidden className={cn('flex shrink-0 [&_svg]:size-16', TONES[row.tone])}>
                {row.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="fga-body-strong text-text-primary tabular-nums">{row.label}</span>
                <span className="fga-caption text-admin-text-tertiary tabular-nums">{row.hint}</span>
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
