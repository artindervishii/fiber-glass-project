'use client';

import { ArrowRight, ChevronRight, Link2, Lock, ScrollText } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '@/components/button/Button';
import { Badge } from '@/components/feedback/StatusBadge';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Drawer } from '@/components/overlay/Drawer';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { type AuditEvent, RELATED_SIZE, useAuditEvent, useRelatedAuditEvents } from './api';
import { actionTone, changeOf, isValues, otherDetails, recordHref } from './auditView';
import { useAuditText, useEntryTime } from './useAuditText';

const tileTones = {
  success: 'bg-status-success-subtle text-status-success-text',
  warning: 'bg-status-warning-subtle text-status-warning-text',
  danger: 'bg-status-danger-subtle text-status-danger-text',
  accent: 'bg-accent-subtle text-admin-accent-strong',
} as const;

/**
 * Audit entry (14 Audit Log): who did what to which record, the values before and after, what else was recorded,
 * and the other entries about the same record. Entries are read-only.
 */
export function AuditEntryDrawer({
  entryId,
  listed,
  onOpenChange,
  onSelect,
}: {
  entryId: string | undefined;
  /** The entry as the list already has it, shown while its own request is under way. */
  listed?: AuditEvent;
  onOpenChange: (open: boolean) => void;
  onSelect: (entryId: string) => void;
}) {
  const t = useTranslations('audit.entry');
  const query = useAuditEvent(entryId);
  const entry = query.data ?? listed;
  const href = entry ? recordHref(entry) : undefined;

  const copyLink = async () => {
    if (!entryId) return;
    try {
      await navigator.clipboard.writeText(
        new URL(recordRoutes.auditEntry(entryId), window.location.origin).href,
      );
      notify.success(t('linkCopied'));
    } catch {
      notify.error(t('copyFailed'));
    }
  };

  return (
    <Drawer
      open={Boolean(entryId)}
      onOpenChange={onOpenChange}
      title={t('title')}
      widthClassName="w-drawer-wide"
      footer={
        entry ? (
          <>
            <Button icon={<Link2 strokeWidth={1.75} />} onClick={() => void copyLink()}>
              {t('copyLink')}
            </Button>
            {href ? (
              <Button asChild variant="primary">
                <Link href={href}>
                  {t('openRecord')}
                  <ArrowRight aria-hidden strokeWidth={1.75} />
                </Link>
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      {entry ? (
        <EntryBody entry={entry} onSelect={onSelect} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : (
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-16">
          <Skeleton className="h-44 w-2/3" />
          <Skeleton className="h-120 w-full" />
        </div>
      )}
    </Drawer>
  );
}

function EntryBody({ entry, onSelect }: { entry: AuditEvent; onSelect: (entryId: string) => void }) {
  const t = useTranslations('audit.entry');
  const text = useAuditText();
  const format = useFormatter();
  const tone = actionTone(entry.action);
  const change = changeOf(entry.details);
  const details = otherDetails(entry.details);
  const affected = text.affected(entry);
  const href = recordHref(entry);

  return (
    <div className="flex flex-col gap-24">
      <div className="flex items-start gap-12">
        <span
          aria-hidden
          className={cn(
            'flex size-32 shrink-0 items-center justify-center rounded-control [&_svg]:size-16',
            tone in tileTones
              ? tileTones[tone as keyof typeof tileTones]
              : 'bg-surface-sunken text-admin-text-secondary',
          )}
        >
          <ScrollText strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="fga-body-strong text-text-primary">{text.action(entry.action)}</p>
          <p className="fga-caption text-admin-text-tertiary">
            <time dateTime={entry.occurredAt}>
              {format.dateTime(new Date(entry.occurredAt), { dateStyle: 'full', timeStyle: 'medium' })}
            </time>
          </p>
        </div>
        <Badge tone="neutral" icon={Lock} dot={false}>
          {t('readOnly')}
        </Badge>
      </div>

      <dl className="flex flex-col gap-12">
        <Row label={t('performedBy')}>{text.actor(entry)}</Row>
        <Row label={t('affectedRecord')}>
          {href ? (
            <Link
              href={href}
              className="rounded-cell text-admin-accent-strong underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring"
            >
              {affected.primary}
            </Link>
          ) : (
            affected.primary
          )}
          {affected.secondary ? (
            <span className="block fga-caption text-admin-text-tertiary">{affected.secondary}</span>
          ) : null}
        </Row>
        {entry.requestId ? (
          <Row label={t('requestId')}>
            <span className="fga-caption font-mono break-all text-admin-text-secondary">
              {entry.requestId}
            </span>
          </Row>
        ) : null}
      </dl>

      {change ? (
        <section className="flex flex-col gap-8">
          <h3 className="fga-heading-card text-text-primary">{t('change')}</h3>
          <div className="overflow-x-auto rounded-card border border-admin-border-default">
            <table className="w-full border-collapse">
              <thead>
                <tr className="h-table-row-compact border-b border-admin-border-default bg-admin-surface-subtle">
                  <th scope="col" className="px-16 text-left fga-label text-admin-text-tertiary">
                    {t('field')}
                  </th>
                  <th scope="col" className="px-12 text-left fga-label text-admin-text-tertiary">
                    {t('previousValue')}
                  </th>
                  <th scope="col" className="px-12 text-left fga-label text-admin-text-tertiary">
                    {t('newValue')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {change.map((row) => (
                  <tr
                    key={row.field}
                    className="h-table-row-compact border-b border-admin-border-default last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="px-16 text-left fga-body-default font-normal text-text-primary"
                    >
                      {text.field(row.field)}
                    </th>
                    <td className="px-12 fga-body-default text-admin-text-secondary">
                      {text.value(row.field, row.before)}
                    </td>
                    <td
                      className={cn(
                        'px-12 fga-body-default text-text-primary',
                        row.changed && 'font-semibold',
                      )}
                    >
                      {text.value(row.field, row.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {details.length > 0 ? (
        <section className="flex flex-col gap-8">
          <h3 className="fga-heading-card text-text-primary">{t('details')}</h3>
          <dl className="flex flex-col gap-10">
            {details.map(([key, value]) => (
              <Row key={key} label={text.field(key)}>
                {isValues(value) ? (
                  <ul className="flex flex-col gap-2">
                    {Object.entries(value).map(([inner, innerValue]) => (
                      <li key={inner} className="break-words">
                        <span className="text-admin-text-tertiary">{text.field(inner)}: </span>
                        {text.value(inner, innerValue)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="break-words">{text.value(key, value)}</span>
                )}
              </Row>
            ))}
          </dl>
        </section>
      ) : null}

      <RelatedEntries entry={entry} onSelect={onSelect} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2 tablet:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] tablet:gap-16">
      <dt className="fga-body-default text-admin-text-tertiary">{label}</dt>
      <dd className="min-w-0 fga-body-default text-text-primary">{children}</dd>
    </div>
  );
}

function RelatedEntries({ entry, onSelect }: { entry: AuditEvent; onSelect: (entryId: string) => void }) {
  const t = useTranslations('audit.entry');
  const text = useAuditText();
  const time = useEntryTime();
  const query = useRelatedAuditEvents(entry);
  if (!entry.entityId) return null;

  const others = query.data?.items.filter((other) => other.id !== entry.id).slice(0, RELATED_SIZE) ?? [];
  return (
    <section className="flex flex-col gap-8">
      <h3 className="fga-heading-card text-text-primary">{t('related')}</h3>
      {query.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : query.isError ? (
        <p role="alert" className="fga-body-default text-status-danger-text">
          {t('relatedFailed')}
        </p>
      ) : others.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('noRelated')}</p>
      ) : (
        <ul className="flex flex-col">
          {others.map((other) => (
            <li key={other.id} className="border-b border-admin-border-default">
              <button
                type="button"
                onClick={() => onSelect(other.id)}
                className="flex min-h-table-row-compact w-full items-center gap-16 rounded-cell py-6 text-left outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring"
              >
                <time
                  dateTime={other.occurredAt}
                  className="w-120 shrink-0 fga-body-default text-admin-text-tertiary"
                >
                  {time(other.occurredAt)}
                </time>
                <span className="min-w-0 flex-1 truncate fga-body-default text-text-primary">
                  {t('relatedLine', { action: text.action(other.action), actor: text.actor(other) })}
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-16 shrink-0 text-admin-text-tertiary"
                  strokeWidth={1.75}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
