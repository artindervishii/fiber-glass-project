'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Paperclip, Plus, Send, Trash2, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { RadioGroup as RadioPrimitive } from 'radix-ui';
import { useMemo, useState } from 'react';
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useFieldArray,
  useForm,
  useWatch,
} from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { FileDropzone, FileRow } from '@/components/form/FileDropzone';
import { Input } from '@/components/form/Input';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Textarea } from '@/components/form/Textarea';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { EmployeeChooser, TeamChooser } from '@/features/notifications/Compose';
import { FailureBanner, FormSection } from '@/features/notifications/parts';
import { EmployeeField, useFieldText } from '@/features/qualifications/parts';
import { useFormat } from '@/features/reports/format';
import { RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_BYTES,
  type Briefing,
  type BriefingAudienceType,
  useBriefing,
  useBriefingAction,
  useSaveBriefing,
  useUploadAttachment,
} from './api';
import {
  type BriefingValues,
  briefingBody,
  briefingDefaults,
  briefingValues,
  DEFAULT_REPEAT_MONTHS,
  emptyQuestion,
  isWholeNumber,
  LIMITS,
} from './briefingView';
import { BriefingContent, useAudienceEstimate } from './parts';
import { briefingRoutes } from './routes';

const AUDIENCES: readonly BriefingAudienceType[] = ['ALL', 'TEAMS', 'EMPLOYEES'];

/** Field names in the backend's field errors, mapped to the form's fields. */
const SERVER_FIELDS = {
  title: 'title',
  content: 'content',
  'contactPerson.name': 'contactName',
  'contactPerson.employeeId': 'contactEmployee',
  'contactPerson.phone': 'contactPhone',
  contactPerson: 'contactName',
  audience: 'audience',
  'audience.teamIds': 'teams',
  'audience.employeeIds': 'employees',
  dueOn: 'dueOn',
  repeatEveryMonths: 'repeatMonths',
  questions: 'questions',
  attachmentDocumentId: 'attachment',
} as const satisfies Record<string, keyof BriefingValues>;

function isServerField(field: string): field is keyof typeof SERVER_FIELDS {
  return Object.hasOwn(SERVER_FIELDS, field);
}

/** /safety-briefings/new: an empty draft. */
export function NewBriefing() {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  if (!useCan()('briefings.manage')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <BriefingForm initial={briefingDefaults()} />;
}

/** /safety-briefings/{id}/edit: a draft; a published or archived briefing can no longer change here. */
export function EditBriefing({ id }: { id: string }) {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  const canManage = useCan()('briefings.manage');
  const briefing = useBriefing(canManage ? id : undefined);
  if (!canManage) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  if (briefing.status === 'pending') return <RecordSkeleton label={t('detail.loading')} />;
  if (briefing.status === 'error') {
    return <BriefingLoadFailed error={briefing.error} onRetry={() => void briefing.refetch()} />;
  }
  const current = briefing.data;
  if (current.status !== 'DRAFT') {
    return (
      <PageBody>
        <PageHeader
          breadcrumbs={[
            { label: tNav('safetyBriefings'), href: briefingRoutes.list() },
            { label: current.title },
          ]}
          title={t('form.editTitle')}
        />
        <Banner
          tone="info"
          title={t('form.notDraftTitle')}
          actions={
            <Button asChild>
              <Link href={briefingRoutes.briefing(current.id)}>{t('form.openBriefing')}</Link>
            </Button>
          }
        >
          {t('form.notDraftBody')}
        </Banner>
      </PageBody>
    );
  }
  return (
    <BriefingForm
      key={current.version}
      initial={briefingValues(current)}
      briefing={current}
      onReload={() => briefing.refetch()}
    />
  );
}

/** A briefing that could not be loaded: gone, not allowed, or a failure to retry. */
export function BriefingLoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return (
      <RecordNotFound
        title={t('detail.notFoundTitle')}
        body={t('detail.notFoundBody')}
        backHref={briefingRoutes.list()}
        backLabel={t('detail.backToList')}
      />
    );
  }
  if (error instanceof ApiError && error.status === 403) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('safetyBriefings')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return (
    <PageBody>
      <ErrorState error={error} title={t('detail.errorTitle')} onRetry={onRetry} />
    </PageBody>
  );
}

function useBriefingSchema(today: string) {
  const t = useTranslations('briefings.form');
  return useMemo(() => {
    const required = (max: number, message: string, tooLong: string) =>
      z.string().trim().min(1, message).max(max, tooLong);
    return z
      .object({
        title: required(LIMITS.title, t('errors.title'), t('errors.tooLong', { max: LIMITS.title })),
        content: required(LIMITS.content, t('errors.content'), t('errors.tooLong', { max: LIMITS.content })),
        contactKind: z.enum(['EMPLOYEE', 'NAME']),
        contactEmployee: z
          .object({ id: z.string(), name: z.string(), employeeNumber: z.string().optional() })
          .optional(),
        contactName: z.string().max(LIMITS.contactName, t('errors.tooLong', { max: LIMITS.contactName })),
        contactPhone: z.string().max(LIMITS.contactPhone, t('errors.tooLong', { max: LIMITS.contactPhone })),
        audience: z.enum(['ALL', 'TEAMS', 'EMPLOYEES']),
        teams: z.array(z.object({ id: z.string(), name: z.string() })),
        employees: z.array(z.object({ id: z.string(), name: z.string(), employeeNumber: z.string() })),
        dueOn: z.string().optional(),
        repeat: z.boolean(),
        repeatMonths: z.string(),
        questions: z
          .array(
            z.object({
              text: required(
                LIMITS.question,
                t('errors.question'),
                t('errors.tooLong', { max: LIMITS.question }),
              ),
              options: z
                .array(
                  z.object({
                    text: required(
                      LIMITS.option,
                      t('errors.option'),
                      t('errors.tooLong', { max: LIMITS.option }),
                    ),
                  }),
                )
                .min(LIMITS.options.min)
                .max(LIMITS.options.max),
              correct: z.number().int().min(0),
            }),
          )
          .max(LIMITS.questions),
        attachment: z
          .object({ documentId: z.string(), fileName: z.string(), sizeBytes: z.number() })
          .optional(),
      })
      .superRefine((values, ctx) => {
        if (values.contactKind === 'EMPLOYEE' && !values.contactEmployee) {
          ctx.addIssue({ code: 'custom', path: ['contactEmployee'], message: t('errors.contactEmployee') });
        }
        if (values.contactKind === 'NAME' && !values.contactName.trim()) {
          ctx.addIssue({ code: 'custom', path: ['contactName'], message: t('errors.contactName') });
        }
        if (values.audience === 'TEAMS' && values.teams.length === 0) {
          ctx.addIssue({ code: 'custom', path: ['teams'], message: t('errors.teams') });
        }
        if (values.audience === 'EMPLOYEES' && values.employees.length === 0) {
          ctx.addIssue({ code: 'custom', path: ['employees'], message: t('errors.employees') });
        }
        if (!values.dueOn) {
          ctx.addIssue({ code: 'custom', path: ['dueOn'], message: t('errors.dueOn') });
        } else if (values.dueOn < today) {
          ctx.addIssue({ code: 'custom', path: ['dueOn'], message: t('errors.dueInPast') });
        }
        if (
          values.repeat &&
          !isWholeNumber(values.repeatMonths, LIMITS.repeatMonths.min, LIMITS.repeatMonths.max)
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['repeatMonths'],
            message: t('errors.repeatMonths', { min: LIMITS.repeatMonths.min, max: LIMITS.repeatMonths.max }),
          });
        }
      });
  }, [t, today]);
}

type Acting = 'save' | 'publish';

function BriefingForm({
  initial,
  briefing,
  onReload,
}: {
  initial: BriefingValues;
  briefing?: Briefing;
  /** Loads the stored draft again after someone else changed it. */
  onReload?: () => Promise<unknown>;
}) {
  const t = useTranslations('briefings');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const format = useFormat();
  const fieldText = useFieldText();
  const errorMessage = useErrorMessage();
  const timeZone = useTimeZone() ?? 'UTC';
  const today = todayIn(timeZone);
  const schema = useBriefingSchema(today);
  const save = useSaveBriefing();
  const publish = useBriefingAction('publish');
  const form = useForm<BriefingValues>({ resolver: zodResolver(schema), defaultValues: initial });
  const { errors, submitCount } = form.formState;
  const [acting, setActing] = useState<Acting>();
  const [confirming, setConfirming] = useState<BriefingValues>();
  const [failure, setFailure] = useState<{ title: string; error: unknown }>();
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const values = useWatch({ control: form.control }) as BriefingValues;
  const estimate = useAudienceEstimate(
    values.audience,
    values.teams.map((team) => team.id),
    values.employees.length,
  );
  const busy = acting !== undefined;
  const back = briefing ? briefingRoutes.briefing(briefing.id) : briefingRoutes.list();

  /** Shows the backend's field errors on their fields; false when none of them names a form field. */
  function showFieldErrors(error: unknown): boolean {
    if (!(error instanceof ApiError) || error.fieldErrors.length === 0) return false;
    let matched = false;
    for (const fieldError of error.fieldErrors) {
      if (!isServerField(fieldError.field)) continue;
      form.setError(SERVER_FIELDS[fieldError.field], { type: 'server', message: fieldText(fieldError.code) });
      matched = true;
    }
    return matched;
  }

  function saveDraft(next: BriefingValues): Promise<Briefing | undefined> {
    return save
      .mutateAsync(
        briefing
          ? { kind: 'update', id: briefing.id, body: briefingBody(next, briefing.version) }
          : { kind: 'create', body: briefingBody(next) },
      )
      .catch((error: unknown) => {
        if (briefing && error instanceof ApiError && error.isConflict) setConflict(true);
        else if (!showFieldErrors(error)) setFailure({ title: t('form.saveFailed'), error });
        return undefined;
      });
  }

  function onSave() {
    setFailure(undefined);
    void form.handleSubmit(async (next) => {
      setActing('save');
      const saved = await saveDraft(next);
      setActing(undefined);
      if (!saved) return;
      notify.success(t('toast.draftSaved'));
      if (!briefing) router.replace(briefingRoutes.edit(saved.id));
    })();
  }

  function onPublish() {
    setFailure(undefined);
    void form.handleSubmit((next) => setConfirming(next))();
  }

  async function confirmPublish() {
    if (!confirming) return;
    setActing('publish');
    const saved = await saveDraft(confirming);
    if (!saved) {
      setActing(undefined);
      setConfirming(undefined);
      return;
    }
    try {
      const published = await publish.mutateAsync(saved.id);
      notify.success(t('toast.published', { count: published.recipients }));
      router.push(briefingRoutes.briefing(published.id));
    } catch (error) {
      setConfirming(undefined);
      setActing(undefined);
      if (showFieldErrors(error)) return;
      if (briefing) {
        setFailure({ title: t('form.publishFailed'), error });
      } else {
        // The draft exists now: keep editing it, so a second try does not create another one.
        notify.error(t('toast.savedNotPublished', { reason: errorMessage(error) }));
        router.replace(briefingRoutes.edit(saved.id));
      }
    }
  }

  const actions = (
    <>
      <Button asChild variant="ghost" size="large">
        <Link href={back}>{t('actions.cancel')}</Link>
      </Button>
      <Button size="large" onClick={onSave} loading={acting === 'save'} disabled={busy}>
        {t('actions.saveDraft')}
      </Button>
      <Button
        variant="primary"
        size="large"
        icon={<Send strokeWidth={1.75} />}
        onClick={onPublish}
        loading={acting === 'publish'}
        disabled={busy}
      >
        {t('actions.publish')}
      </Button>
    </>
  );

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: tNav('safetyBriefings'), href: briefingRoutes.list() },
          { label: briefing ? briefing.title || t('untitled') : t('form.newTitle') },
        ]}
        title={briefing ? t('form.editTitle') : t('form.newTitle')}
        description={t('form.description')}
        actions={<div className="hidden flex-wrap items-center gap-8 laptop:flex">{actions}</div>}
      />
      {failure ? <FailureBanner title={failure.title} error={failure.error} /> : null}
      {submitCount > 0 && Object.keys(errors).length > 0 ? (
        <Banner tone="danger" title={t('form.invalid')} />
      ) : null}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
        className="grid items-start gap-16 desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] desktop:gap-24"
      >
        <div className="flex min-w-0 flex-col gap-16">
          <FormSection title={t('form.contentTitle')} description={t('form.contentDescription')}>
            <Field
              label={t('form.title')}
              required
              error={errors.title?.message}
              aside={<Counter value={values.title.length} max={LIMITS.title} />}
            >
              <Input {...form.register('title')} maxLength={LIMITS.title} disabled={busy} />
            </Field>
            <Field
              label={t('form.content')}
              required
              error={errors.content?.message}
              hint={t('form.contentHint')}
            >
              <Textarea {...form.register('content')} rows={12} maxLength={LIMITS.content} disabled={busy} />
            </Field>
            <AttachmentField
              value={values.attachment}
              onChange={(next) => form.setValue('attachment', next, { shouldDirty: true })}
              error={errors.attachment?.message}
              disabled={busy}
            />
          </FormSection>

          <FormSection title={t('form.contactTitle')} description={t('form.contactDescription')}>
            <Controller
              control={form.control}
              name="contactKind"
              render={({ field }) => (
                <SegmentedControl
                  aria-label={t('form.contactTitle')}
                  value={field.value}
                  onValueChange={(next) => {
                    field.onChange(next);
                    form.clearErrors(['contactEmployee', 'contactName']);
                  }}
                  className="self-start whitespace-nowrap max-tablet:w-full max-tablet:[&>*]:flex-1"
                  options={[
                    { value: 'EMPLOYEE', label: t('form.contactEmployee') },
                    { value: 'NAME', label: t('form.contactOther') },
                  ]}
                />
              )}
            />
            <div className="grid gap-16 tablet:grid-cols-2">
              {values.contactKind === 'EMPLOYEE' ? (
                <Field label={t('form.contactPerson')} required error={errors.contactEmployee?.message}>
                  <Controller
                    control={form.control}
                    name="contactEmployee"
                    render={({ field }) => (
                      <EmployeeField
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t('form.chooseEmployee')}
                        disabled={busy}
                      />
                    )}
                  />
                </Field>
              ) : (
                <Field label={t('form.contactName')} required error={errors.contactName?.message}>
                  <Input {...form.register('contactName')} maxLength={LIMITS.contactName} disabled={busy} />
                </Field>
              )}
              <Field label={t('form.contactPhone')} optional error={errors.contactPhone?.message}>
                <Input
                  type="tel"
                  autoComplete="off"
                  {...form.register('contactPhone')}
                  maxLength={LIMITS.contactPhone}
                  disabled={busy}
                />
              </Field>
            </div>
          </FormSection>

          <FormSection title={t('form.audienceTitle')} description={t('form.audienceDescription')}>
            <Controller
              control={form.control}
              name="audience"
              render={({ field }) => (
                <SegmentedControl
                  aria-label={t('form.audienceTitle')}
                  value={field.value}
                  onValueChange={(next) => {
                    field.onChange(next);
                    form.clearErrors(['teams', 'employees', 'audience']);
                  }}
                  className="self-start whitespace-nowrap max-tablet:w-full max-tablet:[&>*]:flex-1"
                  options={AUDIENCES.map((value) => ({ value, label: t(`audience.${value}`) }))}
                />
              )}
            />
            {values.audience === 'TEAMS' ? (
              <Controller
                control={form.control}
                name="teams"
                render={({ field }) => (
                  <TeamChooser value={field.value} onChange={field.onChange} error={errors.teams?.message} />
                )}
              />
            ) : null}
            {values.audience === 'EMPLOYEES' ? (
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
            {errors.audience?.message ? (
              <p role="alert" className="fga-label text-status-danger-text">
                {errors.audience.message}
              </p>
            ) : null}
            <p role="status" className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
              <UsersRound aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
              <span>
                {estimate === undefined ? t('form.reachUnknown') : t('form.reach', { count: estimate })}
              </span>
            </p>
          </FormSection>

          <FormSection title={t('form.dueTitle')} description={t('form.dueDescription')}>
            <Field
              label={t('form.dueOn')}
              required
              error={errors.dueOn?.message}
              className="tablet:max-w-[14rem]"
            >
              <Controller
                control={form.control}
                name="dueOn"
                render={({ field }) => (
                  <DatePicker
                    value={field.value}
                    onValueChange={field.onChange}
                    isDisabled={(day) => day < today}
                    disabled={busy}
                  />
                )}
              />
            </Field>
            <div className="flex flex-col gap-12 border-t border-admin-border-default pt-16">
              <Controller
                control={form.control}
                name="repeat"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (checked && !form.getValues('repeatMonths').trim()) {
                        form.setValue('repeatMonths', String(DEFAULT_REPEAT_MONTHS));
                      }
                    }}
                    label={t('form.repeat')}
                    disabled={busy}
                  />
                )}
              />
              {values.repeat ? (
                <Field
                  label={t('form.repeatMonths')}
                  required
                  error={errors.repeatMonths?.message}
                  hint={t('form.repeatHint')}
                  className="tablet:max-w-[14rem]"
                >
                  <Input
                    inputMode="numeric"
                    {...form.register('repeatMonths')}
                    maxLength={2}
                    disabled={busy}
                  />
                </Field>
              ) : null}
            </div>
          </FormSection>

          <QuestionsSection control={form.control} register={form.register} errors={errors} disabled={busy} />
        </div>
        <Preview values={values} format={format} />
      </form>
      <div className="flex flex-wrap items-center justify-end gap-8 laptop:hidden">{actions}</div>
      <ConfirmDialog
        open={confirming !== undefined}
        onOpenChange={(open) => {
          if (!open && acting !== 'publish') setConfirming(undefined);
        }}
        icon={<Send strokeWidth={1.75} />}
        tone="accent"
        title={t('publish.title')}
        confirmLabel={
          estimate === undefined ? t('publish.confirm') : t('publish.confirmCount', { count: estimate })
        }
        onConfirm={() => void confirmPublish()}
        pending={acting === 'publish'}
      >
        <p>
          {estimate === undefined
            ? t('publish.bodyUnknown', { date: confirming?.dueOn ? format.date(confirming.dueOn) : '' })
            : t('publish.body', {
                count: estimate,
                date: confirming?.dueOn ? format.date(confirming.dueOn) : '',
              })}
        </p>
        <p className="mt-8">{t('publish.locked')}</p>
      </ConfirmDialog>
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
  const t = useTranslations('briefings.form');
  return (
    <span className="fga-caption text-admin-text-tertiary tabular-nums">
      {t('counter', { count: value, max })}
    </span>
  );
}

/** The optional PDF: uploaded at once, then referenced by the draft. */
function AttachmentField({
  value,
  onChange,
  error,
  disabled,
}: {
  value: BriefingValues['attachment'];
  onChange: (next: BriefingValues['attachment']) => void;
  error?: string;
  disabled: boolean;
}) {
  const t = useTranslations('briefings.form');
  const errorMessage = useErrorMessage();
  const upload = useUploadAttachment();
  const [problem, setProblem] = useState<{ name: string; message: string }>();

  function choose(files: File[]) {
    const [file] = files;
    if (!file) return;
    setProblem(undefined);
    if (file.type !== ATTACHMENT_ACCEPT) {
      setProblem({ name: file.name, message: t('attachmentType') });
      return;
    }
    if (file.size > ATTACHMENT_MAX_BYTES) {
      setProblem({ name: file.name, message: t('attachmentTooLarge') });
      return;
    }
    upload.mutate(file, {
      onSuccess: (saved) => onChange(saved),
      onError: (failure) => setProblem({ name: file.name, message: errorMessage(failure) }),
    });
  }

  return (
    <Field label={t('attachment')} optional error={error} hint={value ? undefined : t('attachmentHint')}>
      <div className="flex flex-col gap-8">
        {value ? (
          <FileRow
            name={value.fileName}
            state={{ kind: 'uploaded', sizeBytes: value.sizeBytes }}
            onRemove={disabled ? undefined : () => onChange(undefined)}
          />
        ) : null}
        {problem ? (
          <FileRow
            name={problem.name}
            state={{ kind: 'error', message: problem.message }}
            onRemove={() => setProblem(undefined)}
          />
        ) : null}
        {upload.isPending ? (
          <p role="status" className="fga-caption text-admin-text-tertiary">
            {t('attachmentUploading')}
          </p>
        ) : null}
        {value ? null : (
          <FileDropzone
            accept={ATTACHMENT_ACCEPT}
            onFiles={choose}
            disabled={disabled || upload.isPending}
            hint={t('attachmentLimits')}
          />
        )}
      </div>
    </Field>
  );
}

function QuestionsSection({
  control,
  register,
  errors,
  disabled,
}: {
  control: Control<BriefingValues>;
  register: UseFormRegister<BriefingValues>;
  errors: FieldErrors<BriefingValues>;
  disabled: boolean;
}) {
  const t = useTranslations('briefings.form');
  const questions = useFieldArray({ control, name: 'questions' });
  return (
    <FormSection
      title={t('questionsTitle')}
      description={t('questionsDescription', { max: LIMITS.questions })}
    >
      {questions.fields.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('noQuestions')}</p>
      ) : (
        <ol className="flex flex-col gap-16">
          {questions.fields.map((question, index) => (
            <li
              key={question.id}
              className={cn(
                'flex flex-col gap-12',
                index > 0 && 'border-t border-admin-border-default pt-16',
              )}
            >
              <div className="flex items-center justify-between gap-8">
                <h3 className="fga-body-strong text-text-primary">
                  {t('questionNumber', { number: index + 1 })}
                </h3>
                <IconButton
                  label={t('removeQuestion', { number: index + 1 })}
                  icon={<Trash2 strokeWidth={1.75} />}
                  onClick={() => questions.remove(index)}
                  disabled={disabled}
                />
              </div>
              <Field label={t('questionText')} required error={errors.questions?.[index]?.text?.message}>
                <Input
                  {...register(`questions.${index}.text`)}
                  maxLength={LIMITS.question}
                  disabled={disabled}
                />
              </Field>
              <QuestionOptions
                index={index}
                control={control}
                register={register}
                errors={errors}
                disabled={disabled}
              />
            </li>
          ))}
        </ol>
      )}
      {questions.fields.length < LIMITS.questions ? (
        <Button
          icon={<Plus strokeWidth={1.75} />}
          className="self-start border-dashed"
          onClick={() => questions.append(emptyQuestion())}
          disabled={disabled}
        >
          {t('addQuestion')}
        </Button>
      ) : null}
    </FormSection>
  );
}

/** A question's 2–4 answers; the radio marks the one that is correct. */
function QuestionOptions({
  index,
  control,
  register,
  errors,
  disabled,
}: {
  index: number;
  control: Control<BriefingValues>;
  register: UseFormRegister<BriefingValues>;
  errors: FieldErrors<BriefingValues>;
  disabled: boolean;
}) {
  const t = useTranslations('briefings.form');
  const options = useFieldArray({ control, name: `questions.${index}.options` });
  const optionErrors = errors.questions?.[index]?.options;
  return (
    <fieldset className="flex min-w-0 flex-col gap-8">
      <legend className="mb-6 fg-label-caption text-text-primary">{t('answers')}</legend>
      <p className="fga-caption text-admin-text-tertiary">{t('answersHint')}</p>
      <Controller
        control={control}
        name={`questions.${index}.correct`}
        render={({ field }) => (
          <RadioPrimitive.Root
            value={String(field.value)}
            onValueChange={(next) => field.onChange(Number(next))}
            aria-label={t('correctAnswer', { number: index + 1 })}
            className="flex flex-col gap-8"
            disabled={disabled}
          >
            {options.fields.map((option, optionIndex) => {
              const message = optionErrors?.[optionIndex]?.text?.message;
              return (
                <div key={option.id} className="flex flex-col gap-4">
                  <div className="flex items-center gap-8">
                    <RadioPrimitive.Item
                      value={String(optionIndex)}
                      aria-label={t('markCorrect', { number: optionIndex + 1 })}
                      className={cn(
                        'peer flex size-16 shrink-0 items-center justify-center rounded-full border border-admin-border-input bg-surface-default outline-none',
                        'focus-visible:shadow-focus-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-action-primary',
                      )}
                    >
                      <RadioPrimitive.Indicator className="size-8 rounded-full bg-action-primary" />
                    </RadioPrimitive.Item>
                    <Input
                      {...register(`questions.${index}.options.${optionIndex}.text`)}
                      aria-label={t('answerNumber', { number: optionIndex + 1 })}
                      aria-invalid={message ? true : undefined}
                      maxLength={LIMITS.option}
                      disabled={disabled}
                      className="flex-1"
                    />
                    {options.fields.length > LIMITS.options.min ? (
                      <IconButton
                        label={t('removeAnswer', { number: optionIndex + 1 })}
                        icon={<Trash2 strokeWidth={1.75} />}
                        onClick={() => {
                          options.remove(optionIndex);
                          // Keep the mark on the same answer, or on the first when the marked one goes.
                          if (field.value === optionIndex) field.onChange(0);
                          else if (field.value > optionIndex) field.onChange(field.value - 1);
                        }}
                        disabled={disabled}
                      />
                    ) : null}
                  </div>
                  {message ? <p className="pl-24 fga-label text-status-danger-text">{message}</p> : null}
                </div>
              );
            })}
          </RadioPrimitive.Root>
        )}
      />
      {options.fields.length < LIMITS.options.max ? (
        <Button
          variant="ghost"
          icon={<Plus strokeWidth={1.75} />}
          className="self-start"
          onClick={() => options.append({ text: '' })}
          disabled={disabled}
        >
          {t('addAnswer')}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** The briefing as employees will read it in the app, updated while typing. */
function Preview({ values, format }: { values: BriefingValues; format: ReturnType<typeof useFormat> }) {
  const t = useTranslations('briefings');
  const contact =
    values.contactKind === 'EMPLOYEE' ? values.contactEmployee?.name : values.contactName.trim() || undefined;
  return (
    <Card as="section" aria-label={t('form.preview')} className="desktop:sticky desktop:top-24">
      <div className="flex flex-col gap-12">
        <p className="fga-caption text-admin-text-tertiary">{t('form.preview')}</p>
        <h2 className="fga-heading-section break-words text-text-primary">
          {values.title.trim() || t('untitled')}
        </h2>
        {values.dueOn ? (
          <p className="fga-caption text-admin-text-tertiary tabular-nums">
            {t('detail.dueOn', { date: format.date(values.dueOn) })}
          </p>
        ) : null}
        <div className="max-h-[50dvh] overflow-y-auto">
          <BriefingContent content={values.content} placeholder={t('form.previewEmpty')} />
        </div>
        {values.attachment ? (
          <p className="flex items-center gap-6 fga-body-default text-text-primary">
            <Paperclip aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
            <span className="min-w-0 truncate">{values.attachment.fileName}</span>
          </p>
        ) : null}
        {contact ? (
          <p className="border-t border-admin-border-default pt-12 fga-caption text-admin-text-secondary">
            {t('detail.contactLine', { name: contact })}
            {values.contactPhone.trim() ? ` · ${values.contactPhone.trim()}` : ''}
          </p>
        ) : null}
        {values.questions.length > 0 ? (
          <p className="fga-caption text-admin-text-tertiary">
            {t('form.previewQuestions', { count: values.questions.length })}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
