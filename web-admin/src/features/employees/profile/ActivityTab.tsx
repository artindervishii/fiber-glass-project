'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/data/Card';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { Pagination } from '@/components/table/Pagination';
import { useAuditText, useEntryTime } from '@/features/audit/useAuditText';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { type ActivityEntry, useEmployeeActivity } from '../api';
import { useQueryParams } from '../useQueryParams';
import { useProfileEmployee } from './ProfileContext';

const PAGE_SIZE = 20;

/**
 * Employee activity (04): audited changes about the employee, newest first. Details (changed values) come only
 * for accounts with audit.read, who can also open the entry in the audit log.
 */
export function ActivityTab() {
  const t = useTranslations('employees.activity');
  const tTabs = useTranslations('employees.profile.tabs');
  const employee = useProfileEmployee();
  const can = useCan();
  const params = useQueryParams();
  const page = params.getNumber('page', 0);
  const size = params.getNumber('size', PAGE_SIZE);
  const allowed = can('employees.read', 'TEAM');
  const query = useEmployeeActivity(employee.id, page, size);

  if (!allowed) return <PermissionDenied area={tTabs('activity')} headingLevel="h2" />;

  return (
    <Card title={t('title')} description={t('description')} flush>
      {query.isPending ? (
        <div className="flex flex-col gap-12 p-16">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} title={t('failed')} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>
      ) : (
        <>
          <ol className="divide-y divide-admin-border-default">
            {query.data.items.map((entry) => (
              <Entry key={entry.id} entry={entry} linkToAudit={can('audit.read')} />
            ))}
          </ol>
          <div className="border-t border-admin-border-default px-16 py-8">
            <Pagination
              page={query.data}
              onPageChange={(next) => params.set({ page: next || undefined })}
              onPageSizeChange={(next) =>
                params.set({ size: next === PAGE_SIZE ? undefined : next, page: undefined })
              }
            />
          </div>
        </>
      )}
    </Card>
  );
}

function Entry({ entry, linkToAudit }: { entry: ActivityEntry; linkToAudit: boolean }) {
  const t = useTranslations('employees.activity');
  const text = useAuditText();
  const time = useEntryTime();
  const details = Object.entries(entry.details ?? {}).filter(
    ([, value]) => value !== null && value !== undefined,
  );
  return (
    <li className="flex flex-col gap-4 px-16 py-12 tablet:flex-row tablet:items-start tablet:gap-16">
      <time
        dateTime={entry.occurredAt}
        className="shrink-0 fga-caption whitespace-nowrap text-admin-text-tertiary tabular-nums tablet:w-120"
      >
        {time(entry.occurredAt)}
      </time>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="fga-body-default text-text-primary">
          <span className="fga-body-strong">{text.action(entry.action)}</span>
          <span className="text-admin-text-tertiary"> · {text.entity(entry.entityType)}</span>
        </p>
        <p className="fga-caption text-admin-text-tertiary">{t('by', { name: text.actor(entry) })}</p>
        {details.length > 0 ? (
          <p className="fga-caption break-words text-admin-text-secondary">
            {details
              .slice(0, 4)
              .map(([key, value]) => `${text.field(key)}: ${text.value(key, value)}`)
              .join(' · ')}
          </p>
        ) : null}
      </div>
      {linkToAudit ? (
        <Link
          href={recordRoutes.auditEntry(entry.id)}
          className="shrink-0 rounded-control fga-label text-text-accent outline-none hover:underline focus-visible:shadow-focus-ring"
        >
          {t('openInAudit')}
        </Link>
      ) : null}
    </li>
  );
}
