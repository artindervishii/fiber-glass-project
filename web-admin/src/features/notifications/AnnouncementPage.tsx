'use client';

import { BellRing, CopyPlus, Pencil, Trash2, Undo2 } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { EmptyValue, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { TruncatedText } from '@/components/table/TruncatedText';
import { useFormat } from '@/features/reports/format';
import { TeamFilter } from '@/features/reports/lookups';
import { DetailList, DetailRow, RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  type Announcement,
  type Recipient,
  type RecipientFilter,
  useAnnouncement,
  useCancelAnnouncement,
  useDeleteAnnouncement,
  useRecipientCount,
  useRecipients,
  useSendReminder,
} from './api';
import { FailureBanner, PriorityBadge, RecipientStatusMark, useAudienceText, useDeliveryText } from './parts';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

/** /notifications/{id}: a sent announcement with its delivery and read status, or a scheduled one or a draft. */
export function AnnouncementPage({ id }: { id: string }) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const allowed = can('announcements.publish');
  const query = useAnnouncement(allowed ? id : undefined);
  if (!allowed || (query.error instanceof ApiError && query.error.status === 403)) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('notifications')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (query.status === 'pending') return <RecordSkeleton label={t('detail.loading')} />;
  if (query.status === 'error') {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('detail.notFoundTitle')}
          body={t('detail.notFoundBody')}
          backHref={recordRoutes.announcements() as Route}
          backLabel={t('detail.backToList')}
        />
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('detail.errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  return <Detail announcement={query.data} onReload={() => query.refetch()} />;
}

type Open = 'reminder' | 'cancel' | 'delete' | 'conflict';

function Detail({
  announcement,
  onReload,
}: {
  announcement: Announcement;
  onReload: () => Promise<unknown>;
}) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const audienceText = useAudienceText();
  const [open, setOpen] = useState<Open>();
  const [reloading, setReloading] = useState(false);
  const sent = announcement.status === 'SENT';
  const author = announcement.publishedBy.name ?? t('detail.someone');
  const audience = audienceText(announcement);

  const meta: string[] = [];
  if (announcement.status === 'SENT' && announcement.publishedAt) {
    meta.push(t('detail.sentBy', { when: format.moment(announcement.publishedAt), name: author }));
  } else if (announcement.status === 'SCHEDULED' && announcement.scheduledFor) {
    meta.push(t('detail.scheduledBy', { when: format.moment(announcement.scheduledFor), name: author }));
  } else {
    meta.push(t('detail.savedBy', { when: format.moment(announcement.updatedAt), name: author }));
  }
  meta.push(audience);
  if (announcement.confirmationRequested) meta.push(t('detail.confirmationRequested'));
  if (announcement.lastRemindedAt) {
    meta.push(t('detail.lastReminder', { when: format.moment(announcement.lastRemindedAt) }));
  }

  const close = () => setOpen(undefined);
  const conflict = () => setOpen('conflict');

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: tNav('notifications'), href: recordRoutes.announcements() as Route },
          { label: announcement.title || t('untitled') },
        ]}
        title={announcement.title || t('untitled')}
        titleExtra={<StatusBadge status={announcement.status} />}
        description={meta.join(' · ')}
        actions={
          sent ? (
            <>
              <Button asChild size="large">
                <Link href={`/notifications/new?from=${announcement.id}` as Route}>
                  <CopyPlus aria-hidden strokeWidth={1.75} />
                  {t('actions.duplicate')}
                </Link>
              </Button>
              <Button size="large" onClick={() => setOpen('reminder')}>
                <BellRing aria-hidden strokeWidth={1.75} />
                {t('actions.remind')}
              </Button>
            </>
          ) : (
            <>
              <Button size="large" variant="destructive" onClick={() => setOpen('delete')}>
                <Trash2 aria-hidden strokeWidth={1.75} />
                {t('actions.delete')}
              </Button>
              {announcement.status === 'SCHEDULED' ? (
                <Button size="large" onClick={() => setOpen('cancel')}>
                  <Undo2 aria-hidden strokeWidth={1.75} />
                  {t('actions.unschedule')}
                </Button>
              ) : null}
              <Button asChild size="large" variant="primary">
                <Link href={`/notifications/${announcement.id}/edit` as Route}>
                  <Pencil aria-hidden strokeWidth={1.75} />
                  {announcement.status === 'DRAFT' ? t('actions.editDraft') : t('actions.edit')}
                </Link>
              </Button>
            </>
          )
        }
      />
      {announcement.status === 'SCHEDULED' && announcement.scheduledFor ? (
        <Banner
          tone="info"
          title={t('detail.scheduledTitle', { when: format.momentFull(announcement.scheduledFor) })}
        >
          {t('detail.scheduledBody')}
        </Banner>
      ) : null}
      {announcement.status === 'DRAFT' ? (
        <Banner tone="info" title={t('detail.draftTitle')}>
          {t('detail.draftBody')}
        </Banner>
      ) : null}
      {sent ? <SentTiles announcement={announcement} /> : null}
      <div className="grid items-start gap-16 laptop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <MessageCard announcement={announcement} />
        {sent ? <RecipientsCard announcement={announcement} /> : <AudienceCard announcement={announcement} />}
      </div>

      {open === 'reminder' ? (
        <ReminderDialog announcement={announcement} onClose={close} onConflict={conflict} />
      ) : null}
      {open === 'cancel' ? (
        <UnscheduleDialog announcement={announcement} onClose={close} onConflict={conflict} />
      ) : null}
      {open === 'delete' ? (
        <DeleteDialog
          announcement={announcement}
          onClose={close}
          onConflict={conflict}
          onDeleted={() =>
            router.push(
              (announcement.status === 'DRAFT'
                ? '/notifications?view=drafts'
                : '/notifications?view=scheduled') as Route,
            )
          }
        />
      ) : null}
      <RecordChangedDialog
        open={open === 'conflict'}
        onOpenChange={(next) => setOpen(next ? 'conflict' : undefined)}
        title={t('conflict.title')}
        description={t('conflict.body')}
        reloading={reloading}
        onReload={() => {
          setReloading(true);
          void onReload().finally(() => {
            setReloading(false);
            close();
          });
        }}
      />
    </PageBody>
  );
}

function SentTiles({ announcement }: { announcement: Announcement }) {
  const t = useTranslations('notifications.tiles');
  const format = useFormat();
  const waiting = useRecipientCount(announcement.id, 'NOT_DELIVERED', true);
  const recipientsCaption =
    announcement.audience === 'TEAMS'
      ? t('teams', { count: announcement.teams.length })
      : announcement.audience === 'ALL'
        ? t('allEmployees')
        : t('chosen');
  return (
    <div className="grid grid-cols-2 gap-12 laptop:grid-cols-4">
      <StatCard
        label={t('recipients')}
        value={format.number(announcement.recipientCount)}
        caption={recipientsCaption}
      />
      <StatCard
        label={t('delivered')}
        value={format.number(announcement.deliveredCount)}
        loading={waiting.isPending}
        caption={
          waiting.data === undefined
            ? undefined
            : waiting.data === 0
              ? t('allDelivered')
              : t('waiting', { count: waiting.data })
        }
      />
      <StatCard
        label={t('read')}
        value={format.number(announcement.readCount)}
        caption={t('ofRecipients', { count: announcement.recipientCount })}
      />
      <StatCard
        label={t('confirmed')}
        value={announcement.confirmationRequested ? format.number(announcement.confirmedCount) : '–'}
        caption={
          announcement.confirmationRequested
            ? t('ofRecipients', { count: announcement.recipientCount })
            : t('notRequested')
        }
      />
    </div>
  );
}

function MessageCard({ announcement }: { announcement: Announcement }) {
  const t = useTranslations('notifications');
  const format = useFormat();
  const delivery = useDeliveryText();
  const event = announcement.eventStartsAt;
  return (
    <Card title={t('detail.message')}>
      <div className="flex flex-col gap-12">
        <p className="flex flex-wrap items-center gap-8 fga-caption text-admin-text-tertiary">
          <PriorityBadge priority={announcement.priority} />
          {delivery(announcement.priority)}
        </p>
        <h2 className="fga-heading-card break-words text-text-primary">
          {announcement.title || t('untitled')}
        </h2>
        {announcement.body ? (
          <p className="fga-body-default break-words whitespace-pre-line text-admin-text-secondary">
            {announcement.body}
          </p>
        ) : (
          <EmptyValue label={t('detail.noBody')} />
        )}
        {event || announcement.locationName || announcement.locationAddress ? (
          <DetailList className="border-t border-admin-border-default pt-12">
            {event ? (
              <DetailRow label={t('detail.event')}>
                {announcement.eventEndsAt
                  ? t('detail.eventRange', {
                      from: format.momentFull(event),
                      to: format.momentFull(announcement.eventEndsAt),
                    })
                  : format.momentFull(event)}
              </DetailRow>
            ) : null}
            {announcement.locationName || announcement.locationAddress ? (
              <DetailRow label={t('detail.location')}>
                {[announcement.locationName, announcement.locationAddress].filter(Boolean).join(', ')}
              </DetailRow>
            ) : null}
          </DetailList>
        ) : null}
      </div>
    </Card>
  );
}

/** Before sending: who it is meant for, and how many that is right now. */
function AudienceCard({ announcement }: { announcement: Announcement }) {
  const t = useTranslations('notifications');
  const audienceText = useAudienceText();
  const names =
    announcement.audience === 'TEAMS'
      ? announcement.teams.map((team) => team.name)
      : announcement.audience === 'EMPLOYEES'
        ? announcement.employees.map((employee) => `${employee.displayName} · ${employee.employeeNumber}`)
        : [];
  return (
    <Card
      title={t('detail.audience')}
      description={t('detail.recipientsNow', { count: announcement.recipientCount })}
    >
      {names.length === 0 ? (
        <p className="fga-body-default text-text-primary">{audienceText(announcement)}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-admin-border-default">
          {names.map((name) => (
            <li key={name} className="py-8 fga-body-default text-text-primary first:pt-0 last:pb-0">
              {name}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const RECIPIENTS_SIZE = 10;

function RecipientsCard({ announcement }: { announcement: Announcement }) {
  const t = useTranslations('notifications.recipients');
  const format = useFormat();
  const [filter, setFilter] = useState<RecipientFilter>('ALL');
  const [teamId, setTeamId] = useState<string>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(RECIPIENTS_SIZE);
  const list = useRecipients(announcement.id, filter, teamId, page, size, true);
  const filters: RecipientFilter[] = announcement.confirmationRequested
    ? ['ALL', 'NOT_READ', 'READ', 'NOT_CONFIRMED', 'NOT_DELIVERED']
    : ['ALL', 'NOT_READ', 'READ', 'NOT_DELIVERED'];
  const counts: Record<RecipientFilter, number | undefined> = {
    ALL: useRecipientCount(announcement.id, 'ALL', true).data,
    NOT_READ: useRecipientCount(announcement.id, 'NOT_READ', true).data,
    READ: useRecipientCount(announcement.id, 'READ', true).data,
    NOT_CONFIRMED: useRecipientCount(announcement.id, 'NOT_CONFIRMED', announcement.confirmationRequested)
      .data,
    NOT_DELIVERED: useRecipientCount(announcement.id, 'NOT_DELIVERED', true).data,
  };

  const columns = useMemo(() => {
    const helper = dataTableColumns<Recipient>();
    return helper.columns([
      helper.display({
        id: 'employee',
        header: t('columns.employee'),
        cell: ({ row }) => (
          <PersonCell
            name={row.original.employee.displayName}
            secondary={row.original.employee.employeeNumber}
          />
        ),
      }),
      helper.display({
        id: 'team',
        header: t('columns.team'),
        cell: ({ row }) =>
          row.original.team ? (
            <TruncatedText text={row.original.team.name} />
          ) : (
            <EmptyValue label={t('noTeam')} />
          ),
        // Takes the room the other columns leave and truncates there, so rows stay one line high.
        meta: { className: 'hidden w-full max-w-0 min-w-96 tablet:table-cell' },
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => <RecipientStatusMark status={row.original.status} />,
      }),
      helper.display({
        id: 'time',
        header: t('columns.time'),
        cell: ({ row }) => {
          const recipient = row.original;
          const at =
            recipient.status === 'CONFIRMED'
              ? recipient.confirmedAt
              : recipient.status === 'READ'
                ? recipient.readAt
                : undefined;
          if (at) return <span className="whitespace-nowrap tabular-nums">{format.moment(at)}</span>;
          return recipient.lastAppContactAt ? (
            <span className="whitespace-nowrap text-admin-text-tertiary">
              {t('lastSync', { when: format.moment(recipient.lastAppContactAt) })}
            </span>
          ) : (
            <EmptyValue label={t('noContact')} />
          );
        },
        meta: { className: 'hidden text-right tablet:table-cell' },
      }),
    ]);
  }, [format, t]);

  return (
    <Card title={t('title')} flush>
      <DataTable
        label={t('title')}
        density="compact"
        toolbar={
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-8">
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                className="whitespace-nowrap"
                aria-label={t('filterLabel')}
                value={filter}
                onValueChange={(next) => {
                  setFilter(next);
                  setPage(0);
                }}
                options={filters.map((value) => ({
                  value,
                  label: (
                    <>
                      {t(`filter.${value}`)}
                      {counts[value] !== undefined ? (
                        <span className="text-admin-text-tertiary tabular-nums">{counts[value]}</span>
                      ) : null}
                    </>
                  ),
                }))}
              />
            </div>
            <TeamFilter
              value={teamId}
              onChange={(next) => {
                setTeamId(next);
                setPage(0);
              }}
            />
          </div>
        }
        columns={columns}
        data={list.data?.items ?? NO_ROWS}
        getRowId={(row) => row.employee.id}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        page={list.data}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setSize(next);
          setPage(0);
        }}
        itemsLabel={(total) => t('items', { count: total })}
        loadingLabel={t('loading')}
        fetching={list.isFetching && list.isPlaceholderData}
        empty={
          <EmptyState title={filter === 'ALL' && !teamId ? t('emptyTitle') : t('emptyFilteredTitle')}>
            {filter === 'ALL' && !teamId ? t('emptyBody') : t('emptyFilteredBody')}
          </EmptyState>
        }
      />
    </Card>
  );
}

interface ActionDialogProps {
  announcement: Announcement;
  onClose: () => void;
  onConflict: () => void;
}

function ReminderDialog({ announcement, onClose, onConflict }: ActionDialogProps) {
  const t = useTranslations('notifications');
  const [failure, setFailure] = useState<unknown>();
  const remind = useSendReminder(announcement.id);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<BellRing strokeWidth={1.75} />}
      title={t('reminder.title')}
      confirmLabel={t('reminder.confirm')}
      pending={remind.isPending}
      onConfirm={() =>
        remind.mutate(undefined, {
          onSuccess: (result) => {
            notify.success(
              result.remindedCount > 0
                ? t('toast.reminded', { count: result.remindedCount })
                : t('toast.nobodyToRemind'),
            );
            onClose();
          },
          onError: (error) => {
            if (error instanceof ApiError && error.isConflict) {
              onConflict();
              return;
            }
            setFailure(error);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>
          {announcement.confirmationRequested ? t('reminder.bodyConfirm') : t('reminder.body')}{' '}
          {announcement.priority === 'URGENT' ? t('reminder.withSound') : t('reminder.silent')}
        </p>
        {failure ? <FailureBanner title={t('reminder.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}

function UnscheduleDialog({ announcement, onClose, onConflict }: ActionDialogProps) {
  const t = useTranslations('notifications');
  const [failure, setFailure] = useState<unknown>();
  const cancel = useCancelAnnouncement();
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<Undo2 strokeWidth={1.75} />}
      title={t('unschedule.title')}
      confirmLabel={t('unschedule.confirm')}
      pending={cancel.isPending}
      onConfirm={() =>
        cancel.mutate(announcement.id, {
          onSuccess: () => {
            notify.success(t('toast.unscheduled'));
            onClose();
          },
          onError: (error) => {
            if (error instanceof ApiError && error.isConflict) {
              onConflict();
              return;
            }
            setFailure(error);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('unschedule.body')}</p>
        {failure ? <FailureBanner title={t('unschedule.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}

function DeleteDialog({
  announcement,
  onClose,
  onConflict,
  onDeleted,
}: ActionDialogProps & { onDeleted: () => void }) {
  const t = useTranslations('notifications');
  const [failure, setFailure] = useState<unknown>();
  const remove = useDeleteAnnouncement();
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={announcement.status === 'DRAFT' ? t('delete.titleDraft') : t('delete.titleScheduled')}
      confirmLabel={t('delete.confirm')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(announcement.id, {
          onSuccess: () => {
            notify.success(t('toast.deleted'));
            onDeleted();
          },
          onError: (error) => {
            if (error instanceof ApiError && error.isConflict) {
              onConflict();
              return;
            }
            setFailure(error);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('delete.body')}</p>
        {failure ? <FailureBanner title={t('delete.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}
