'use client';

import { Lock } from 'lucide-react';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { type DateRange, addDaysIso, startOfDayInstant } from '@/components/date/dates';
import { DateRangePicker } from '@/components/date/DateRangePicker';
import { EmptyState } from '@/components/feedback/States';
import { Badge } from '@/components/feedback/StatusBadge';
import { Select } from '@/components/form/Select';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { EmptyValue, PersonCell, TwoLineCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { PermissionDenied } from '@/features/shell';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import { type AuditEvent, type AuditQuery, useAuditEvents, useEmployeeAccount } from './api';
import { actionTone, changeOf, ENTITY_TYPES } from './auditView';
import { AuditEntryDrawer } from './AuditEntryDrawer';
import { EmployeeFilter, type PickedEmployee } from './EmployeeFilter';
import { useAuditText, useEntryTime } from './useAuditText';

const ALL = 'ALL';

interface Filters {
  subject?: PickedEmployee;
  actor?: PickedEmployee;
  entityType?: string;
  range?: DateRange;
}

/** Audit Log (14): every audited change and sensitive access, newest first, with filters and entry details. */
export function AuditLog() {
  const t = useTranslations('audit');
  const tShell = useTranslations('shell.nav');
  const can = useCan();
  if (!can('audit.read')) {
    return (
      <PageBody>
        <PermissionDenied area={tShell('audit')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <AuditTrail />;
}

function AuditTrail() {
  const t = useTranslations('audit');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const timeZone = useTimeZone() ?? 'UTC';
  const text = useAuditText();
  const time = useEntryTime();
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Entries name the account that acted: "Performed by" needs the chosen employee's account first.
  const actorAccount = useEmployeeAccount(filters.actor?.id);
  const actorUserId = actorAccount.data?.userId;
  const actorWithoutAccount = Boolean(filters.actor) && actorAccount.isSuccess && !actorUserId;

  const query: AuditQuery = {
    entityType: filters.entityType,
    subjectEmployeeId: filters.subject?.id,
    actorUserId,
    from: filters.range ? startOfDayInstant(filters.range.from, timeZone) : undefined,
    to: filters.range ? startOfDayInstant(addDaysIso(filters.range.to, 1), timeZone) : undefined,
    page,
    size,
  };
  const list = useAuditEvents(query, !filters.actor || Boolean(actorUserId));

  const entryId = searchParams.get('entry') ?? undefined;
  const openEntry = (id: string | undefined) => {
    const params = new URLSearchParams(searchParams);
    if (id) params.set('entry', id);
    else params.delete('entry');
    const search = params.toString();
    router.replace((search ? `${pathname}?${search}` : pathname) as Route, { scroll: false });
  };

  const filter = (changes: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(0);
  };
  const filtered = Object.values(filters).some((value) => value !== undefined);

  const columns = useMemo(() => {
    const helper = dataTableColumns<AuditEvent>();
    const changed = (entry: AuditEvent, side: 'before' | 'after') => {
      const fields = changeOf(entry.details)?.filter((field) => field.changed);
      if (!fields?.length) return <EmptyValue label={t('noValue')} />;
      return fields.map((field) => text.value(field.field, field[side])).join(' · ');
    };
    return helper.columns([
      helper.accessor('occurredAt', {
        header: t('columns.time'),
        cell: ({ row }) => (
          <time dateTime={row.original.occurredAt} className="whitespace-nowrap">
            {time(row.original.occurredAt)}
          </time>
        ),
      }),
      helper.display({
        id: 'actor',
        header: t('columns.actor'),
        cell: ({ row }) => <PersonCell name={text.actor(row.original)} />,
      }),
      helper.accessor('action', {
        header: t('columns.action'),
        cell: ({ row }) => (
          <Badge tone={actionTone(row.original.action)} dot={false}>
            {text.action(row.original.action)}
          </Badge>
        ),
      }),
      helper.display({
        id: 'record',
        header: t('columns.record'),
        cell: ({ row }) => {
          const affected = text.affected(row.original);
          return <TwoLineCell primary={affected.primary} secondary={affected.secondary} />;
        },
      }),
      helper.display({
        id: 'before',
        header: t('columns.before'),
        cell: ({ row }) => (
          <span className="text-admin-text-secondary">{changed(row.original, 'before')}</span>
        ),
      }),
      helper.display({
        id: 'after',
        header: t('columns.after'),
        cell: ({ row }) => changed(row.original, 'after'),
      }),
    ]);
  }, [t, text, time]);

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <span className="flex flex-wrap items-center gap-8">
            <Badge tone="neutral" icon={Lock} dot={false}>
              {t('readOnly')}
            </Badge>
            <span className="fga-caption text-admin-text-tertiary">{t('readOnlyHint')}</span>
          </span>
        }
      />
      <Card flush>
        <DataTable
          label={t('title')}
          toolbar={
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-8">
              <EmployeeFilter
                label={t('filters.employee')}
                value={filters.subject}
                onChange={(subject) => filter({ subject })}
              />
              <DateRangePicker
                value={filters.range}
                onValueChange={(range) => filter({ range })}
                size="filter"
              />
              {filters.range ? (
                <Button variant="ghost" onClick={() => filter({ range: undefined })}>
                  {t('filters.anyTime')}
                </Button>
              ) : null}
              <EmployeeFilter
                label={t('filters.actor')}
                value={filters.actor}
                onChange={(actor) => filter({ actor })}
              />
              <Select
                value={filters.entityType ?? ALL}
                onValueChange={(value) => filter({ entityType: value === ALL ? undefined : value })}
                options={[
                  { value: ALL, label: t('filters.allRecordTypes') },
                  ...ENTITY_TYPES.map((type) => ({ value: type, label: text.entity(type) })),
                ]}
                size="filter"
                aria-label={t('filters.recordType')}
                className="w-auto"
              />
            </div>
          }
          columns={columns}
          data={actorWithoutAccount ? [] : (list.data?.items ?? [])}
          getRowId={(entry) => entry.id}
          status={actorWithoutAccount ? 'success' : actorAccount.isError ? 'error' : list.status}
          error={actorAccount.error ?? list.error}
          onRetry={() => void (actorAccount.isError ? actorAccount.refetch() : list.refetch())}
          onRowClick={(entry) => openEntry(entry.id)}
          page={actorWithoutAccount ? undefined : list.data}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setSize(next);
            setPage(0);
          }}
          itemsLabel={(total) => t('entries', { count: total })}
          empty={
            <EmptyState
              title={filtered ? t('emptyFilteredTitle') : t('emptyTitle')}
              actions={
                filtered ? (
                  <Button
                    onClick={() => {
                      setFilters({});
                      setPage(0);
                    }}
                  >
                    {t('filters.clear')}
                  </Button>
                ) : undefined
              }
            >
              {filtered ? t('emptyFilteredBody') : t('emptyBody')}
            </EmptyState>
          }
        />
      </Card>
      <AuditEntryDrawer
        entryId={entryId}
        listed={list.data?.items.find((entry) => entry.id === entryId)}
        onOpenChange={(open) => {
          if (!open) openEntry(undefined);
        }}
        onSelect={openEntry}
      />
    </PageBody>
  );
}
