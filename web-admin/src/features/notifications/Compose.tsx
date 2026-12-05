'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Megaphone, Plus, Send, UsersRound, X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox, RadioGroup } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input, SearchInput } from '@/components/form/Input';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Textarea } from '@/components/form/Textarea';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Menu, MenuCheckboxItem, MenuContent, MenuTrigger } from '@/components/overlay/Menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { useFormat } from '@/features/reports/format';
import { useTeams } from '@/features/reports/lookups';
import { RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { useDebounced } from '@/features/search/api';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import {
  type Announcement,
  type AnnouncementStatus,
  AUDIENCES,
  PRIORITIES,
  useAnnouncement,
  useAudiencePreview,
  useEmployeeChoices,
  useSaveAnnouncement,
} from './api';
import {
  announcementBody,
  audienceRequest,
  BODY_MAX,
  type ChosenEmployee,
  type ChosenTeam,
  composeDefaults,
  composeFrom,
  type ComposeValues,
  isClockTime,
  primaryStatus,
  TITLE_MAX,
} from './announcementView';
import { FailureBanner, FormSection, PriorityBadge } from './parts';

/** /notifications/new: a new announcement, or (`from`) a copy of an earlier one. */
export function NewAnnouncement({ from }: { from?: string }) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('announcements.publish')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('notifications')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return from ? <Copy id={from} /> : <ComposeForm initial={composeDefaults()} />;
}

function Copy({ id }: { id: string }) {
  const t = useTranslations('notifications');
  const timeZone = useTimeZone() ?? 'UTC';
  const source = useAnnouncement(id);
  if (source.status === 'pending') return <RecordSkeleton label={t('detail.loading')} />;
  if (source.status === 'error')
    return <LoadFailed error={source.error} onRetry={() => void source.refetch()} />;
  return <ComposeForm initial={composeFrom(source.data, timeZone, true)} />;
}

/** /notifications/{id}/edit: a draft or scheduled announcement; a sent one can no longer change. */
export function EditAnnouncement({ id }: { id: string }) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  const timeZone = useTimeZone() ?? 'UTC';
  const announcement = useAnnouncement(can('announcements.publish') ? id : undefined);
  if (!can('announcements.publish')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('notifications')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (announcement.status === 'pending') return <RecordSkeleton label={t('detail.loading')} />;
  if (announcement.status === 'error') {
    return <LoadFailed error={announcement.error} onRetry={() => void announcement.refetch()} />;
  }
  const current = announcement.data;
  if (current.status === 'SENT') {
    return (
      <PageBody>
        <PageHeader
          breadcrumbs={[
            { label: tNav('notifications'), href: recordRoutes.announcements() as Route },
            { label: current.title },
          ]}
          title={t('compose.editTitle')}
        />
        <Banner
          tone="info"
          title={t('compose.alreadySentTitle')}
          actions={
            <Button asChild>
              <Link href={`/notifications/${current.id}` as Route}>{t('compose.openSent')}</Link>
            </Button>
          }
        >
          {t('compose.alreadySentBody')}
        </Banner>
      </PageBody>
    );
  }
  return (
    <ComposeForm
      key={current.version}
      initial={composeFrom(current, timeZone)}
      announcement={current}
      onReload={() => announcement.refetch()}
    />
  );
}

function LoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return (
      <RecordNotFound
        title={t('detail.notFoundTitle')}
        body={t('detail.notFoundBody')}
        backHref={recordRoutes.announcements() as Route}
        backLabel={t('detail.backToList')}
      />
    );
  }
  if (error instanceof ApiError && error.status === 403) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('notifications')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return (
    <PageBody>
      <ErrorState error={error} title={t('detail.errorTitle')} onRetry={onRetry} />
    </PageBody>
  );
}

const SERVER_FIELDS = {
  title: 'title',
  body: 'body',
  teamIds: 'teams',
  employeeIds: 'employees',
  scheduledFor: 'date',
} as const;

function isServerField(field: string): field is keyof typeof SERVER_FIELDS {
  return Object.hasOwn(SERVER_FIELDS, field);
}

function useComposeSchema(intent: { current: AnnouncementStatus }) {
  const t = useTranslations('notifications.form');
  return useMemo(
    () =>
      z
        .object({
          title: z.string(),
          body: z.string(),
          audience: z.enum(['ALL', 'TEAMS', 'EMPLOYEES']),
          teams: z.array(z.object({ id: z.string(), name: z.string() })),
          employees: z.array(z.object({ id: z.string(), name: z.string(), employeeNumber: z.string() })),
          priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']),
          delivery: z.enum(['NOW', 'LATER']),
          date: z.string().optional(),
          time: z.string(),
          confirmationRequested: z.boolean(),
        })
        .superRefine((values, ctx) => {
          const draft = intent.current === 'DRAFT';
          const title = values.title.trim();
          if (!title) ctx.addIssue({ code: 'custom', path: ['title'], message: t('titleRequired') });
          if (title.length > TITLE_MAX) {
            ctx.addIssue({ code: 'custom', path: ['title'], message: t('tooLong', { max: TITLE_MAX }) });
          }
          if (values.body.trim().length > BODY_MAX) {
            ctx.addIssue({ code: 'custom', path: ['body'], message: t('tooLong', { max: BODY_MAX }) });
          }
          if (draft) return;
          if (!values.body.trim())
            ctx.addIssue({ code: 'custom', path: ['body'], message: t('bodyRequired') });
          if (values.audience === 'TEAMS' && values.teams.length === 0) {
            ctx.addIssue({ code: 'custom', path: ['teams'], message: t('teamsRequired') });
          }
          if (values.audience === 'EMPLOYEES' && values.employees.length === 0) {
            ctx.addIssue({ code: 'custom', path: ['employees'], message: t('employeesRequired') });
          }
          if (intent.current === 'SCHEDULED') {
            if (!values.date) ctx.addIssue({ code: 'custom', path: ['date'], message: t('dateRequired') });
            if (!isClockTime(values.time)) {
              ctx.addIssue({ code: 'custom', path: ['time'], message: t('timeInvalid') });
            }
          }
        }),
    [intent, t],
  );
}

function ComposeForm({
  initial,
  announcement,
  onReload,
}: {
  initial: ComposeValues;
  announcement?: Announcement;
  /** Loads the stored announcement again after someone else changed it. */
  onReload?: () => Promise<unknown>;
}) {
  const t = useTranslations('notifications');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const fieldMessage = useFieldErrorMessage();
  const timeZone = useTimeZone() ?? 'UTC';
  const save = useSaveAnnouncement();
  const intent = useRef<AnnouncementStatus>('SENT');
  const [acting, setActing] = useState<AnnouncementStatus>();
  const [failure, setFailure] = useState<unknown>();
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const schema = useComposeSchema(intent);
  const form = useForm<ComposeValues>({ resolver: zodResolver(schema), defaultValues: initial });
  const { errors, submitCount } = form.formState;
  const [title, body, audience, teams, employees, priority, delivery, confirmationRequested] = useWatch({
    control: form.control,
    name: [
      'title',
      'body',
      'audience',
      'teams',
      'employees',
      'priority',
      'delivery',
      'confirmationRequested',
    ],
  });
  const preview = useAudiencePreview(audienceRequest({ audience, teams, employees }));
  const recipients = preview.data?.recipientCount;
  const primary = primaryStatus(delivery);
  const busy = save.isPending;
  const back = (announcement ? `/notifications/${announcement.id}` : recordRoutes.announcements()) as Route;

  function submit(status: AnnouncementStatus) {
    intent.current = status;
    setFailure(undefined);
    void form.handleSubmit((values) => send(values, status))();
  }

  function send(values: ComposeValues, status: AnnouncementStatus) {
    const request = announcementBody(values, status, timeZone);
    setActing(status);
    save.mutate(
      announcement
        ? { kind: 'update', id: announcement.id, body: { ...request, version: announcement.version } }
        : { kind: 'create', body: request },
      {
        onSuccess: (saved) => {
          if (saved.status === 'SENT') {
            notify.success(t('toast.sent', { count: saved.recipientCount }));
            router.push(`/notifications/${saved.id}` as Route);
          } else if (saved.status === 'SCHEDULED') {
            notify.success(
              t('toast.scheduled', { when: saved.scheduledFor ? format.momentFull(saved.scheduledFor) : '' }),
            );
            router.push(`/notifications/${saved.id}` as Route);
          } else {
            notify.success(t('toast.draftSaved'));
            if (!announcement) router.replace(`/notifications/${saved.id}/edit` as Route);
          }
        },
        onError: (error) => {
          if (announcement && error instanceof ApiError && error.isConflict) {
            setConflict(true);
            return;
          }
          if (error instanceof ApiError && error.fieldErrors.length > 0) {
            let matched = false;
            for (const fieldError of error.fieldErrors) {
              if (!isServerField(fieldError.field)) continue;
              const message =
                fieldError.field === 'scheduledFor' && fieldError.code === 'TOO_SMALL'
                  ? t('form.inThePast')
                  : fieldMessage(fieldError.code);
              form.setError(SERVER_FIELDS[fieldError.field], { type: 'server', message });
              matched = true;
            }
            if (matched) return;
          }
          setFailure(error);
        },
        onSettled: () => setActing(undefined),
      },
    );
  }

  const primaryLabel =
    primary === 'SCHEDULED'
      ? t('actions.schedule')
      : recipients !== undefined
        ? t('actions.sendTo', { count: recipients })
        : t('actions.send');
  const actions = (
    <>
      <Button asChild variant="ghost" size="large">
        <Link href={back}>{t('actions.cancel')}</Link>
      </Button>
      <Button size="large" onClick={() => submit('DRAFT')} loading={acting === 'DRAFT'} disabled={busy}>
        {t('actions.saveDraft')}
      </Button>
      <Button
        variant="primary"
        size="large"
        icon={<Send strokeWidth={1.75} />}
        onClick={() => submit(primary)}
        loading={acting === primary}
        disabled={busy}
      >
        {primaryLabel}
      </Button>
    </>
  );

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: tNav('notifications'), href: recordRoutes.announcements() as Route },
          { label: announcement ? announcement.title || t('untitled') : t('compose.newTitle') },
        ]}
        title={announcement ? t('compose.editTitle') : t('compose.newTitle')}
        description={t('compose.description')}
        actions={<div className="hidden flex-wrap items-center gap-8 laptop:flex">{actions}</div>}
      />
      {failure ? <FailureBanner title={t('compose.failed')} error={failure} /> : null}
      {submitCount > 0 && Object.keys(errors).length > 0 ? (
        <Banner tone="danger" title={t('compose.invalid')} />
      ) : null}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit(primary);
        }}
        className="grid items-start gap-16 desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] desktop:gap-24"
      >
        <div className="flex min-w-0 flex-col gap-16">
          <FormSection title={t('compose.messageTitle')} description={t('compose.messageDescription')}>
            <Field
              label={t('form.title')}
              required
              error={errors.title?.message}
              hint={t('form.titleHint')}
              aside={<Counter value={title.length} max={TITLE_MAX} />}
            >
              <Input {...form.register('title')} maxLength={TITLE_MAX} disabled={busy} />
            </Field>
            <Field
              label={t('form.body')}
              required
              error={errors.body?.message}
              hint={t('form.bodyHint')}
              aside={<Counter value={body.length} max={BODY_MAX} />}
            >
              <Textarea {...form.register('body')} rows={5} maxLength={BODY_MAX} disabled={busy} />
            </Field>
          </FormSection>

          <FormSection title={t('compose.audienceTitle')} description={t('compose.audienceDescription')}>
            <Controller
              control={form.control}
              name="audience"
              render={({ field }) => (
                <SegmentedControl
                  aria-label={t('compose.audienceTitle')}
                  value={field.value}
                  onValueChange={(next) => {
                    field.onChange(next);
                    form.clearErrors(['teams', 'employees']);
                  }}
                  className="self-start whitespace-nowrap max-tablet:w-full max-tablet:[&>*]:flex-1"
                  options={AUDIENCES.map((value) => ({ value, label: t(`compose.audience.${value}`) }))}
                />
              )}
            />
            {audience === 'TEAMS' ? (
              <Controller
                control={form.control}
                name="teams"
                render={({ field }) => (
                  <TeamChooser value={field.value} onChange={field.onChange} error={errors.teams?.message} />
                )}
              />
            ) : null}
            {audience === 'EMPLOYEES' ? (
              <Controller
                control={form.control}
                name="employees"
                render={({ field }) => (
                  <EmployeeChooser
                    value={field.value}
                    onChange={field.onChange}
                    error={errors.employees?.message}
                  />
                )}
              />
            ) : null}
            <AudienceLine preview={preview} />
          </FormSection>

          <FormSection title={t('compose.deliveryTitle')} description={t('compose.deliveryDescription')}>
            <Controller
              control={form.control}
              name="priority"
              render={({ field }) => (
                <RadioGroup
                  aria-label={t('form.priority')}
                  value={field.value}
                  onValueChange={field.onChange}
                  options={PRIORITIES.map((value) => ({
                    value,
                    label: (
                      <span className="flex flex-col">
                        <span className="fga-body-strong text-text-primary">{t(`priority.${value}`)}</span>
                        <span className="fga-caption text-admin-text-tertiary">
                          {t(`priorityHint.${value}`)}
                        </span>
                      </span>
                    ),
                  }))}
                  className="gap-12"
                />
              )}
            />
            <div className="flex flex-col gap-12 border-t border-admin-border-default pt-16">
              <Controller
                control={form.control}
                name="delivery"
                render={({ field }) => (
                  <RadioGroup
                    aria-label={t('form.when')}
                    orientation="horizontal"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      { value: 'NOW', label: t('form.now') },
                      { value: 'LATER', label: t('form.later') },
                    ]}
                  />
                )}
              />
              {delivery === 'LATER' ? (
                <div className="grid gap-12 tablet:grid-cols-[minmax(0,12rem)_minmax(0,8rem)]">
                  <Field label={t('form.date')} required error={errors.date?.message}>
                    <Controller
                      control={form.control}
                      name="date"
                      render={({ field }) => (
                        <DatePicker
                          value={field.value}
                          onValueChange={field.onChange}
                          isDisabled={(day) => day < todayIn(timeZone)}
                          disabled={busy}
                        />
                      )}
                    />
                  </Field>
                  <Field label={t('form.time')} required error={errors.time?.message}>
                    <Input type="time" step={60} {...form.register('time')} disabled={busy} />
                  </Field>
                  <p className="fga-caption text-admin-text-tertiary tablet:col-span-2">
                    {t('form.timeZone', { zone: timeZone })}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="border-t border-admin-border-default pt-16">
              <Controller
                control={form.control}
                name="confirmationRequested"
                render={({ field }) => (
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    label={t('form.confirmation')}
                    disabled={busy}
                  />
                )}
              />
            </div>
          </FormSection>
        </div>
        <PhonePreview
          title={title}
          body={body}
          priority={priority}
          teamsAudience={audience === 'TEAMS'}
          confirmationRequested={confirmationRequested}
        />
      </form>
      <div className="flex flex-wrap items-center justify-end gap-8 laptop:hidden">{actions}</div>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        title={t('conflict.title')}
        description={t('conflict.body')}
        reloading={reloading}
        onReload={() => {
          setReloading(true);
          void (onReload?.() ?? Promise.resolve()).finally(() => {
            setReloading(false);
            setConflict(false);
          });
        }}
      />
    </PageBody>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  const t = useTranslations('notifications.form');
  return (
    <span className="fga-caption text-admin-text-tertiary tabular-nums">
      {t('counter', { count: value, max })}
    </span>
  );
}

function AudienceLine({ preview }: { preview: ReturnType<typeof useAudiencePreview> }) {
  const t = useTranslations('notifications.compose');
  const errorMessage = useErrorMessage();
  let content: ReactNode;
  if (preview.fetchStatus === 'idle' && preview.status === 'pending') content = t('reachChoose');
  else if (preview.status === 'pending') {
    content = (
      <>
        <Spinner /> {t('reachLoading')}
      </>
    );
  } else if (preview.status === 'error') {
    content = (
      <span className="text-status-danger-text">
        {t('reachFailed', { reason: errorMessage(preview.error) })}
      </span>
    );
  } else {
    content = t('reach', {
      recipients: preview.data.recipientCount,
      reachable: preview.data.pushReachableCount,
      notSeen: preview.data.notSeenTodayCount,
    });
  }
  return (
    <p role="status" className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
      <UsersRound aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
      <span>{content}</span>
    </p>
  );
}

function Chip({
  children,
  removeLabel,
  onRemove,
}: {
  children: ReactNode;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <li className="inline-flex h-control-default max-w-full items-center gap-2 rounded-control border border-admin-accent-border bg-accent-subtle pr-2 pl-12 fga-body-default text-admin-accent-strong">
      <span className="truncate">{children}</span>
      <IconButton
        size="small"
        label={removeLabel}
        icon={<X strokeWidth={1.75} />}
        onClick={onRemove}
        noTooltip
      />
    </li>
  );
}

export function TeamChooser({
  value,
  onChange,
  error,
}: {
  value: ChosenTeam[];
  onChange: (teams: ChosenTeam[]) => void;
  error?: string;
}) {
  const t = useTranslations('notifications.compose');
  const teams = useTeams();
  const chosen = new Set(value.map((team) => team.id));
  return (
    <div className="flex flex-col gap-6">
      <ul aria-label={t('chosenTeams')} className="flex flex-wrap items-center gap-8">
        {value.map((team) => (
          <Chip
            key={team.id}
            removeLabel={t('removeTeam', { team: team.name })}
            onRemove={() => onChange(value.filter((item) => item.id !== team.id))}
          >
            {team.name}
          </Chip>
        ))}
        <li>
          <Menu>
            <MenuTrigger asChild>
              <Button icon={<Plus strokeWidth={1.75} />} className="border-dashed">
                {t('addTeam')}
              </Button>
            </MenuTrigger>
            <MenuContent
              align="start"
              label={t('addTeam')}
              className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
            >
              {teams.isPending ? (
                <p className="px-8 py-6 fga-caption text-admin-text-tertiary">{t('loadingTeams')}</p>
              ) : teams.isError ? (
                <p role="alert" className="px-8 py-6 fga-caption text-status-danger-text">
                  {t('teamsFailed')}
                </p>
              ) : teams.data.items.length === 0 ? (
                <p className="px-8 py-6 fga-caption text-admin-text-tertiary">{t('noTeams')}</p>
              ) : (
                teams.data.items.map((team) => (
                  <MenuCheckboxItem
                    key={team.id}
                    checked={chosen.has(team.id)}
                    onCheckedChange={(checked) =>
                      onChange(
                        checked
                          ? [...value, { id: team.id, name: team.name }]
                          : value.filter((item) => item.id !== team.id),
                      )
                    }
                  >
                    {t('teamWithMembers', { team: team.name, count: team.memberCount })}
                  </MenuCheckboxItem>
                ))
              )}
            </MenuContent>
          </Menu>
        </li>
      </ul>
      {error ? (
        <p role="alert" className="fga-label text-status-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function EmployeeChooser({
  value,
  onChange,
  error,
}: {
  value: ChosenEmployee[];
  onChange: (employees: ChosenEmployee[]) => void;
  error?: string;
}) {
  const t = useTranslations('notifications.compose');
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 200);
  const query = useEmployeeChoices(search);
  const chosen = new Set(value.map((employee) => employee.id));

  function toggle(employee: ChosenEmployee) {
    onChange(
      chosen.has(employee.id) ? value.filter((item) => item.id !== employee.id) : [...value, employee],
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ul aria-label={t('chosenEmployees')} className="flex flex-wrap items-center gap-8">
        {value.map((employee) => (
          <Chip
            key={employee.id}
            removeLabel={t('removeEmployee', { name: employee.name })}
            onRemove={() => onChange(value.filter((item) => item.id !== employee.id))}
          >
            {employee.name}
          </Chip>
        ))}
        <li>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button icon={<Plus strokeWidth={1.75} />} className="border-dashed">
                {t('addEmployee')}
              </Button>
            </PopoverTrigger>
            <PopoverContent label={t('addEmployee')} align="start" className="flex w-menu flex-col gap-8 p-8">
              <SearchInput
                value={text}
                onValueChange={setText}
                placeholder={t('searchEmployee')}
                aria-label={t('searchEmployee')}
                autoFocus
              />
              {search.length < 2 ? (
                <p className="px-4 fga-caption text-admin-text-tertiary">{t('typeToSearch')}</p>
              ) : query.isPending ? (
                <p
                  role="status"
                  className="flex items-center gap-8 px-4 fga-body-default text-admin-text-tertiary"
                >
                  <Spinner />
                  {t('searching')}
                </p>
              ) : query.isError ? (
                <p role="alert" className="px-4 fga-body-default text-status-danger-text">
                  {t('searchFailed', { reason: errorMessage(query.error) })}
                </p>
              ) : query.data.items.length === 0 ? (
                <p className="px-4 fga-body-default text-admin-text-tertiary">{t('noMatches')}</p>
              ) : (
                <ul className="flex flex-col">
                  {query.data.items.map((employee) => {
                    const picked = chosen.has(employee.id);
                    return (
                      <li key={employee.id}>
                        <button
                          type="button"
                          aria-pressed={picked}
                          onClick={() =>
                            toggle({
                              id: employee.id,
                              name: employee.displayName,
                              employeeNumber: employee.employeeNumber,
                            })
                          }
                          className="flex w-full items-center gap-8 rounded-cell px-6 py-6 text-left outline-none hover:bg-surface-sunken focus-visible:shadow-focus-ring"
                        >
                          <Avatar name={employee.displayName} size="small" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate fga-body-default text-text-primary">
                              {employee.displayName}
                            </span>
                            <span className="truncate fga-caption text-admin-text-tertiary">
                              {[employee.employeeNumber, employee.team?.name].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                          {picked ? (
                            <Check
                              aria-hidden
                              className="size-16 shrink-0 text-text-accent"
                              strokeWidth={2}
                            />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </PopoverContent>
          </Popover>
        </li>
      </ul>
      {error ? (
        <p role="alert" className="fga-label text-status-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * How the announcement reaches the phone: the push (generic heading and the title, as lock screens show it)
 * unless it is Normal, and the entry in the app's notification list.
 */
function PhonePreview({
  title,
  body,
  priority,
  teamsAudience,
  confirmationRequested,
}: {
  title: string;
  body: string;
  priority: ComposeValues['priority'];
  teamsAudience: boolean;
  confirmationRequested: boolean;
}) {
  const t = useTranslations('notifications.preview');
  const shownTitle = title.trim() || t('titlePlaceholder');
  return (
    <Card
      title={t('title')}
      description={t('description')}
      className="desktop:sticky desktop:top-[calc(var(--spacing-top-bar)+var(--spacing-16))]"
    >
      <div className="flex flex-col gap-16">
        <section className="flex flex-col gap-8" aria-label={t('push')}>
          <h3 className="fga-label text-admin-text-tertiary">{t('push')}</h3>
          {priority === 'NORMAL' ? (
            <p className="fga-body-default text-admin-text-secondary">{t('noPush')}</p>
          ) : (
            <div className="flex flex-col gap-2 rounded-card bg-surface-sunken p-12">
              <p className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
                <Megaphone aria-hidden className="size-12" strokeWidth={1.75} />
                {t('pushMeta')}
              </p>
              <p className="fga-body-strong text-text-primary">
                {teamsAudience ? t('pushTeam') : t('pushCompany')}
              </p>
              <p className="line-clamp-2 fga-body-default break-words text-text-primary">{shownTitle}</p>
              <p className="pt-4 fga-caption text-admin-text-tertiary">
                {priority === 'URGENT' ? t('withSound') : t('silent')}
              </p>
            </div>
          )}
          <p className="fga-caption text-admin-text-tertiary">{t('lockScreenNote')}</p>
        </section>
        <section className="flex flex-col gap-8" aria-label={t('inApp')}>
          <h3 className="fga-label text-admin-text-tertiary">{t('inApp')}</h3>
          <div className="flex flex-col gap-6 rounded-card bg-surface-sunken p-12">
            <span className="flex items-center gap-8 fga-caption text-admin-text-tertiary">
              <PriorityBadge priority={priority} />
              {t('now')}
            </span>
            <p className="fga-body-strong break-words text-text-primary">{shownTitle}</p>
            <p className="line-clamp-4 fga-body-default break-words whitespace-pre-line text-admin-text-secondary">
              {body.trim() || t('bodyPlaceholder')}
            </p>
            {priority === 'IMPORTANT' ? (
              <p className="fga-caption text-admin-text-tertiary">{t('pinned')}</p>
            ) : null}
            {confirmationRequested ? (
              <p className="fga-caption text-admin-text-tertiary">{t('confirmation')}</p>
            ) : null}
          </div>
        </section>
      </div>
    </Card>
  );
}
