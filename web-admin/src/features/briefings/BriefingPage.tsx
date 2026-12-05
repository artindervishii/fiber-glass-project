'use client';

import {
  Archive,
  BellRing,
  CalendarClock,
  CopyPlus,
  Download,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Send,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { StatCard } from '@/components/data/Stat';
import { todayIn } from '@/components/date/dates';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { EmptyState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/overlay/Menu';
import { EmptyValue, NumberCell, PersonCell } from '@/components/table/cells';
import { DataTable, dataTableColumns } from '@/components/table/DataTable';
import { FilterBar } from '@/components/table/FilterBar';
import { TruncatedText } from '@/components/table/TruncatedText';
import { ChoiceFilter } from '@/features/employees/ChoiceFilter';
import { EmployeeChooser } from '@/features/notifications/Compose';
import type { ChosenEmployee } from '@/features/notifications/announcementView';
import { FailureBanner } from '@/features/notifications/parts';
import { useFormat } from '@/features/reports/format';
import { downloadThroughBff, TeamFilter } from '@/features/reports/lookups';
import { DetailList, DetailRow, RecordSkeleton } from '@/features/reports/parts';
import { useDebounced } from '@/features/search/api';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useCan } from '@/lib/auth/AccessProvider';
import {
  type Briefing,
  briefingFiles,
  type BriefingRecipientStatus,
  type Recipient,
  RECIPIENT_STATUSES,
  useAddRecipients,
  useBriefing,
  useBriefingAction,
  useChangeDueDate,
  useRecipients,
  useRemind,
} from './api';
import { BriefingLoadFailed } from './BriefingForm';
import { BriefingContent, BriefingStatusMark, RecipientStatusMark, useAudienceEstimate } from './parts';
import { briefingRoutes } from './routes';

/** A stable empty page while the list loads: DataTable keeps its rows by reference. */
const NO_ROWS: never[] = [];

/** /safety-briefings/{id}: the briefing as employees read it, and who has confirmed it. */
export function BriefingPage({ id }: { id: string }) {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const allowed = can('briefings.read', 'TEAM') || can('briefings.manage');
  const query = useBriefing(allowed ? id : undefined);
  if (!allowed) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (query.status === 'pending') return <RecordSkeleton label={t('detail.loading')} />;
  if (query.status === 'error') {
    return <BriefingLoadFailed error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <Detail key={query.data.id} briefing={query.data} onReload={() => query.refetch()} />;
}

type Open = 'publish' | 'remind' | 'dueDate' | 'recipients' | 'archive' | 'conflict';

function Detail({ briefing, onReload }: { briefing: Briefing; onReload: () => Promise<unknown> }) {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const canManage = useCan()('briefings.manage');
  const duplicate = useBriefingAction('duplicate');
  const [open, setOpen] = useState<Open>();
  const [reloading, setReloading] = useState(false);
  const close = () => setOpen(undefined);
  const conflict = () => setOpen('conflict');
  const errorText = useErrorMessage();
  const published = briefing.status === 'PUBLISHED';
  /** Published at some point, so it has recipients and a proof; a draft archived unpublished never had either. */
  const sentOut = Boolean(briefing.publishedAt);

  const meta: string[] = [];
  if (briefing.publishedAt) meta.push(t('detail.publishedOn', { date: format.dayOf(briefing.publishedAt) }));
  else meta.push(t('savedOn', { date: format.dayOf(briefing.updatedAt) }));
  meta.push(t('detail.dueOn', { date: format.date(briefing.dueOn) }));
  if (briefing.repeatEveryMonths) meta.push(t('repeatsEvery', { count: briefing.repeatEveryMonths }));
  if (briefing.nextRoundOn) meta.push(t('detail.nextRound', { date: format.date(briefing.nextRoundOn) }));

  function copy() {
    duplicate.mutate(briefing.id, {
      onSuccess: (draft) => {
        notify.success(t('toast.duplicated'));
        router.push(briefingRoutes.edit(draft.id));
      },
      onError: (error) => notify.error(t('toast.duplicateFailed', { reason: errorText(error) })),
    });
  }

  const proofMenu = (
    <Menu>
      <MenuTrigger asChild>
        <Button size="large" icon={<Download strokeWidth={1.75} />}>
          {t('actions.proof')}
        </Button>
      </MenuTrigger>
      <MenuContent align="end" label={t('actions.proof')}>
        {(['PDF', 'CSV'] as const).map((kind) => (
          <MenuItem
            key={kind}
            onSelect={() =>
              void downloadThroughBff(
                briefingFiles.proof(briefing.id, kind),
                `briefing-proof.${kind.toLowerCase()}`,
              ).catch((error: unknown) =>
                notify.error(t('toast.downloadFailed', { reason: errorText(error) })),
              )
            }
          >
            {t(`actions.proof${kind}`)}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );

  let actions: ReactNode = sentOut ? proofMenu : null;
  if (canManage) {
    actions =
      briefing.status === 'DRAFT' ? (
        <>
          <Menu>
            <MenuTrigger asChild>
              <Button size="large" icon={<MoreHorizontal strokeWidth={1.75} />} loading={duplicate.isPending}>
                {t('actions.more')}
              </Button>
            </MenuTrigger>
            <MenuContent align="end" label={t('actions.more')}>
              <MenuItem icon={<CopyPlus strokeWidth={1.75} />} onSelect={copy}>
                {t('actions.duplicate')}
              </MenuItem>
              <MenuItem icon={<Archive strokeWidth={1.75} />} onSelect={() => setOpen('archive')}>
                {t('actions.archive')}
              </MenuItem>
            </MenuContent>
          </Menu>
          <Button size="large" icon={<Send strokeWidth={1.75} />} onClick={() => setOpen('publish')}>
            {t('actions.publish')}
          </Button>
          <Button asChild size="large" variant="primary">
            <Link href={briefingRoutes.edit(briefing.id)}>
              <Pencil aria-hidden strokeWidth={1.75} />
              {t('actions.editDraft')}
            </Link>
          </Button>
        </>
      ) : (
        <>
          {sentOut ? proofMenu : null}
          <Menu>
            <MenuTrigger asChild>
              <Button size="large" icon={<MoreHorizontal strokeWidth={1.75} />} loading={duplicate.isPending}>
                {t('actions.more')}
              </Button>
            </MenuTrigger>
            <MenuContent align="end" label={t('actions.more')}>
              {published ? (
                <>
                  <MenuItem icon={<CalendarClock strokeWidth={1.75} />} onSelect={() => setOpen('dueDate')}>
                    {t('actions.changeDueDate')}
                  </MenuItem>
                  <MenuItem icon={<UserPlus strokeWidth={1.75} />} onSelect={() => setOpen('recipients')}>
                    {t('actions.addRecipients')}
                  </MenuItem>
                </>
              ) : null}
              <MenuItem icon={<CopyPlus strokeWidth={1.75} />} onSelect={copy}>
                {t('actions.duplicate')}
              </MenuItem>
              {published ? (
                <MenuItem icon={<Archive strokeWidth={1.75} />} onSelect={() => setOpen('archive')}>
                  {t('actions.archive')}
                </MenuItem>
              ) : null}
            </MenuContent>
          </Menu>
          {published ? (
            <Button
              size="large"
              variant="primary"
              icon={<BellRing strokeWidth={1.75} />}
              onClick={() => setOpen('remind')}
              disabled={briefing.recipients - briefing.confirmed === 0}
            >
              {t('actions.remind')}
            </Button>
          ) : null}
        </>
      );
  }

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: tNav('safetyBriefings'), href: briefingRoutes.list() },
          { label: briefing.title || t('untitled') },
        ]}
        title={briefing.title || t('untitled')}
        titleExtra={<BriefingStatusMark status={briefing.status} />}
        description={meta.join(' · ')}
        actions={actions}
      />
      {briefing.status === 'DRAFT' ? (
        <Banner tone="info" title={t('detail.draftTitle')}>
          {t('detail.draftBody')}
        </Banner>
      ) : null}
      {briefing.status === 'ARCHIVED' ? (
        <Banner tone="info" title={t('detail.archivedTitle')}>
          {sentOut ? t('detail.archivedBody') : t('detail.archivedDraftBody')}
        </Banner>
      ) : null}
      {sentOut ? <Tiles briefing={briefing} /> : null}
      <div className="grid items-start gap-16 laptop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ContentCard briefing={briefing} />
        {sentOut ? <RecipientsCard briefing={briefing} /> : <AudienceCard briefing={briefing} />}
      </div>

      {open === 'publish' ? (
        <PublishDialog briefing={briefing} onClose={close} onConflict={conflict} />
      ) : null}
      {open === 'remind' ? <RemindDialog briefing={briefing} onClose={close} /> : null}
      {open === 'dueDate' ? (
        <DueDateDialog briefing={briefing} onClose={close} onConflict={conflict} />
      ) : null}
      {open === 'recipients' ? <AddRecipientsDialog briefing={briefing} onClose={close} /> : null}
      {open === 'archive' ? (
        <ArchiveDialog briefing={briefing} onClose={close} onConflict={conflict} />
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

function Tiles({ briefing }: { briefing: Briefing }) {
  const t = useTranslations('briefings.tiles');
  const format = useFormat();
  const pending = Math.max(0, briefing.recipients - briefing.confirmed);
  return (
    <div className="grid grid-cols-2 gap-12 laptop:grid-cols-4">
      <StatCard
        label={t('recipients')}
        value={format.number(briefing.recipients)}
        caption={t(`audience.${briefing.audienceType}`)}
      />
      <StatCard
        label={t('confirmed')}
        dotClassName="bg-status-success"
        value={format.number(briefing.confirmed)}
        caption={t('ofRecipients', { count: briefing.recipients })}
      />
      <StatCard
        label={t('pending')}
        dotClassName="bg-status-warning"
        value={format.number(pending)}
        caption={t('dueOn', { date: format.date(briefing.dueOn) })}
      />
      <StatCard
        label={t('overdue')}
        dotClassName="bg-status-danger"
        value={format.number(briefing.overdue)}
        caption={briefing.overdue > 0 ? t('overdueCaption') : t('noneOverdue')}
      />
    </div>
  );
}

function ContentCard({ briefing }: { briefing: Briefing }) {
  const t = useTranslations('briefings');
  const format = useFormat();
  const errorText = useErrorMessage();
  const contact = briefing.contactPerson;
  const contactName = contact.employee?.displayName ?? contact.name;
  return (
    <Card title={t('detail.content')} description={t('detail.contentDescription')}>
      <div className="flex flex-col gap-16">
        <BriefingContent content={briefing.content} />
        {briefing.attachment ? (
          <button
            type="button"
            onClick={() =>
              void downloadThroughBff(
                briefingFiles.attachment(briefing.id),
                briefing.attachment?.fileName ?? 'briefing.pdf',
              ).catch((error: unknown) =>
                notify.error(t('toast.downloadFailed', { reason: errorText(error) })),
              )
            }
            className="flex items-center gap-6 self-start rounded-control fga-body-strong text-text-accent underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring"
          >
            <Paperclip aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-all">{briefing.attachment.fileName}</span>
          </button>
        ) : null}
        <DetailList className="border-t border-admin-border-default pt-12">
          <DetailRow label={t('detail.contact')}>
            {contactName ? (
              <>
                {contactName}
                {contact.phone ? <span className="text-admin-text-tertiary"> · {contact.phone}</span> : null}
              </>
            ) : (
              <EmptyValue label={t('detail.noContact')} />
            )}
          </DetailRow>
          <DetailRow label={t('detail.due')}>
            <span className="tabular-nums">{format.date(briefing.dueOn)}</span>
          </DetailRow>
          <DetailRow label={t('detail.repeat')}>
            {briefing.repeatEveryMonths
              ? t('repeatsEvery', { count: briefing.repeatEveryMonths })
              : t('detail.noRepeat')}
          </DetailRow>
        </DetailList>
        <section
          aria-labelledby="briefing-questions"
          className="flex flex-col gap-12 border-t border-admin-border-default pt-12"
        >
          <h3 id="briefing-questions" className="fga-body-strong text-text-primary">
            {t('detail.questions', { count: briefing.questions.length })}
          </h3>
          {briefing.questions.length === 0 ? (
            <p className="fga-body-default text-admin-text-tertiary">{t('detail.noQuestions')}</p>
          ) : (
            <ol className="flex list-decimal flex-col gap-12 pl-20">
              {briefing.questions.map((question) => (
                <li key={question.id} className="fga-body-default text-text-primary">
                  <p className="break-words">{question.text}</p>
                  <ul className="mt-4 flex flex-col gap-2">
                    {question.options.map((option) => {
                      const correct = option.id === question.correctOptionId;
                      return (
                        <li
                          key={option.id}
                          className={
                            correct ? 'fga-body-strong text-status-success-text' : 'text-admin-text-secondary'
                          }
                        >
                          {option.text}
                          {correct ? <span className="fga-caption"> · {t('detail.correct')}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </Card>
  );
}

/** Before publishing: who the draft is meant for, and about how many people that is now. */
function AudienceCard({ briefing }: { briefing: Briefing }) {
  const t = useTranslations('briefings');
  const estimate = useAudienceEstimate(
    briefing.audience.type,
    (briefing.audience.teams ?? []).map((team) => team.id),
    briefing.audience.employees?.length ?? 0,
  );
  const names =
    briefing.audience.type === 'TEAMS'
      ? (briefing.audience.teams ?? []).map((team) => team.name)
      : briefing.audience.type === 'EMPLOYEES'
        ? (briefing.audience.employees ?? []).map((employee) =>
            [employee.displayName, employee.employeeNumber].filter(Boolean).join(' · '),
          )
        : [];
  return (
    <Card
      title={t('detail.audience')}
      description={
        estimate === undefined || briefing.status !== 'DRAFT'
          ? undefined
          : t('form.reach', { count: estimate })
      }
    >
      {names.length === 0 ? (
        <p className="fga-body-default text-text-primary">{t(`audience.${briefing.audience.type}`)}</p>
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

function RecipientsCard({ briefing }: { briefing: Briefing }) {
  const t = useTranslations('briefings.recipients');
  const format = useFormat();
  const [status, setStatus] = useState<BriefingRecipientStatus>();
  const [teamId, setTeamId] = useState<string>();
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 250);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const list = useRecipients(briefing.id, {
    status,
    teamId,
    overdueOnly,
    q: search || undefined,
    page,
    size,
  });
  const filtered = Boolean(status || teamId || overdueOnly || search);
  const clear = () => {
    setStatus(undefined);
    setTeamId(undefined);
    setOverdueOnly(false);
    setText('');
    setPage(0);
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
        meta: { className: 'hidden w-full max-w-0 min-w-96 tablet:table-cell' },
      }),
      helper.display({
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => (
          <RecipientStatusMark status={row.original.status} overdue={row.original.overdue} />
        ),
      }),
      helper.display({
        id: 'confirmedAt',
        header: t('columns.confirmedAt'),
        cell: ({ row }) =>
          row.original.confirmedAt ? (
            <span className="whitespace-nowrap tabular-nums">{format.moment(row.original.confirmedAt)}</span>
          ) : (
            <EmptyValue label={t('notConfirmed')} />
          ),
        meta: { className: 'hidden laptop:table-cell' },
      }),
      helper.display({
        id: 'attempts',
        header: t('columns.attempts'),
        cell: ({ row }) => <NumberCell>{format.number(row.original.attempts)}</NumberCell>,
        meta: { align: 'right', className: 'hidden tablet:table-cell' },
      }),
    ]);
  }, [format, t]);

  return (
    <Card title={t('title')} flush>
      <DataTable
        label={t('title')}
        density="compact"
        toolbar={
          <FilterBar
            search={{
              value: text,
              onValueChange: (next) => {
                setText(next);
                setPage(0);
              },
              label: t('search'),
            }}
            filters={
              <>
                <ChoiceFilter
                  label={t('filters.status')}
                  value={status}
                  options={RECIPIENT_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
                  onChange={(next) => {
                    setStatus(next as BriefingRecipientStatus | undefined);
                    setPage(0);
                  }}
                />
                <TeamFilter
                  value={teamId}
                  onChange={(next) => {
                    setTeamId(next);
                    setPage(0);
                  }}
                />
                <Checkbox
                  checked={overdueOnly}
                  onCheckedChange={(checked) => {
                    setOverdueOnly(checked);
                    setPage(0);
                  }}
                  label={t('filters.overdueOnly')}
                />
              </>
            }
            onClearAll={filtered ? clear : undefined}
          />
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
          <EmptyState title={filtered ? t('emptyFilteredTitle') : t('emptyTitle')}>
            {filtered ? t('emptyFilteredBody') : t('emptyBody')}
          </EmptyState>
        }
      />
    </Card>
  );
}

interface ActionDialogProps {
  briefing: Briefing;
  onClose: () => void;
  onConflict: () => void;
}

function PublishDialog({ briefing, onClose, onConflict }: ActionDialogProps) {
  const t = useTranslations('briefings');
  const format = useFormat();
  const timeZone = useTimeZone() ?? 'UTC';
  const [failure, setFailure] = useState<unknown>();
  const publish = useBriefingAction('publish');
  const estimate = useAudienceEstimate(
    briefing.audience.type,
    (briefing.audience.teams ?? []).map((team) => team.id),
    briefing.audience.employees?.length ?? 0,
  );
  const duePassed = briefing.dueOn < todayIn(timeZone);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<Send strokeWidth={1.75} />}
      tone="accent"
      title={t('publish.title')}
      confirmLabel={
        estimate === undefined ? t('publish.confirm') : t('publish.confirmCount', { count: estimate })
      }
      pending={publish.isPending}
      onConfirm={() =>
        publish.mutate(briefing.id, {
          onSuccess: (saved) => {
            notify.success(t('toast.published', { count: saved.recipients }));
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
          {estimate === undefined
            ? t('publish.bodyUnknown', { date: format.date(briefing.dueOn) })
            : t('publish.body', { count: estimate, date: format.date(briefing.dueOn) })}
        </p>
        <p>{t('publish.locked')}</p>
        {duePassed ? <Banner tone="warning" title={t('publish.duePassed')} /> : null}
        {failure ? <FailureBanner title={t('publish.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}

function RemindDialog({ briefing, onClose }: Omit<ActionDialogProps, 'onConflict'>) {
  const t = useTranslations('briefings');
  const [failure, setFailure] = useState<unknown>();
  const remind = useRemind(briefing.id);
  const pending = Math.max(0, briefing.recipients - briefing.confirmed);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<BellRing strokeWidth={1.75} />}
      title={t('remind.title')}
      confirmLabel={t('remind.confirm', { count: pending })}
      pending={remind.isPending}
      onConfirm={() =>
        remind.mutate(undefined, {
          onSuccess: (result) => {
            notify.success(
              result.notified > 0
                ? t('toast.reminded', { count: result.notified })
                : t('toast.nobodyToRemind'),
            );
            onClose();
          },
          onError: setFailure,
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('remind.body', { count: pending })}</p>
        {failure instanceof ApiError && failure.isConflict ? (
          <Banner tone="warning" title={t('remind.tooSoonTitle')}>
            {t('remind.tooSoonBody')}
          </Banner>
        ) : failure ? (
          <FailureBanner title={t('remind.failed')} error={failure} />
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

function DueDateDialog({ briefing, onClose, onConflict }: ActionDialogProps) {
  const t = useTranslations('briefings');
  const timeZone = useTimeZone() ?? 'UTC';
  const today = todayIn(timeZone);
  const [dueOn, setDueOn] = useState<string | undefined>(briefing.dueOn);
  const [problem, setProblem] = useState<string>();
  const [failure, setFailure] = useState<unknown>();
  const change = useChangeDueDate(briefing.id);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<CalendarClock strokeWidth={1.75} />}
      title={t('dueDate.title')}
      confirmLabel={t('dueDate.confirm')}
      pending={change.isPending}
      onConfirm={() => {
        setFailure(undefined);
        if (!dueOn) {
          setProblem(t('form.errors.dueOn'));
          return;
        }
        if (dueOn < today) {
          setProblem(t('form.errors.dueInPast'));
          return;
        }
        change.mutate(
          { dueOn, version: briefing.version },
          {
            onSuccess: () => {
              notify.success(t('toast.dueDateChanged'));
              onClose();
            },
            onError: (error) => {
              if (error instanceof ApiError && error.isConflict) {
                onConflict();
                return;
              }
              setFailure(error);
            },
          },
        );
      }}
    >
      <div className="flex flex-col gap-12">
        <p>{t('dueDate.body')}</p>
        <Field label={t('form.dueOn')} required error={problem}>
          <DatePicker
            value={dueOn}
            onValueChange={(next) => {
              setDueOn(next);
              setProblem(undefined);
            }}
            isDisabled={(day) => day < today}
            disabled={change.isPending}
          />
        </Field>
        {failure ? <FailureBanner title={t('dueDate.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}

function AddRecipientsDialog({ briefing, onClose }: Omit<ActionDialogProps, 'onConflict'>) {
  const t = useTranslations('briefings');
  const [chosen, setChosen] = useState<ChosenEmployee[]>([]);
  const [problem, setProblem] = useState<string>();
  const [failure, setFailure] = useState<unknown>();
  const add = useAddRecipients(briefing.id);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      icon={<UserPlus strokeWidth={1.75} />}
      title={t('addRecipients.title')}
      confirmLabel={
        chosen.length > 0
          ? t('addRecipients.confirmCount', { count: chosen.length })
          : t('addRecipients.confirm')
      }
      pending={add.isPending}
      onConfirm={() => {
        setFailure(undefined);
        if (chosen.length === 0) {
          setProblem(t('form.errors.employees'));
          return;
        }
        add.mutate(
          chosen.map((employee) => employee.id),
          {
            onSuccess: () => {
              notify.success(t('toast.recipientsAdded', { count: chosen.length }));
              onClose();
            },
            onError: setFailure,
          },
        );
      }}
    >
      <div className="flex flex-col gap-12">
        <p>{t('addRecipients.body')}</p>
        <EmployeeChooser
          value={chosen}
          onChange={(next) => {
            setChosen(next);
            setProblem(undefined);
          }}
          error={problem}
        />
        {failure ? <FailureBanner title={t('addRecipients.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}

function ArchiveDialog({ briefing, onClose, onConflict }: ActionDialogProps) {
  const t = useTranslations('briefings');
  const [failure, setFailure] = useState<unknown>();
  const archive = useBriefingAction('archive');
  const pending = Math.max(0, briefing.recipients - briefing.confirmed);
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      tone="warning"
      icon={<Archive strokeWidth={1.75} />}
      title={t('archive.title')}
      confirmLabel={t('archive.confirm')}
      pending={archive.isPending}
      onConfirm={() =>
        archive.mutate(briefing.id, {
          onSuccess: () => {
            notify.success(t('toast.archived'));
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
          {briefing.status === 'DRAFT'
            ? t('archive.bodyDraft')
            : pending > 0
              ? t('archive.bodyPending', { count: pending })
              : t('archive.body')}
        </p>
        {failure ? <FailureBanner title={t('archive.failed')} error={failure} /> : null}
      </div>
    </ConfirmDialog>
  );
}
