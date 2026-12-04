'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, ChevronDown, Download, Eye, Save, X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Spinner } from '@/components/button/Spinner';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { DatePicker } from '@/components/date/DatePicker';
import { Badge } from '@/components/feedback/StatusBadge';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox, RadioGroup } from '@/components/form/Choice';
import { controlClasses, Field, useFieldControl } from '@/components/form/Field';
import { Input, SearchInput } from '@/components/form/Input';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { Select } from '@/components/form/Select';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Dialog } from '@/components/overlay/Dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { FormSection } from '@/features/notifications/parts';
import { useDebounced } from '@/features/search/api';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { cn } from '@/lib/cn';
import { ApprovalOptions, WeekNotice } from './ApprovalWeeks';
import {
  type ReportDefinition,
  type ReportKey,
  type ReportTemplate,
  useApprovalWeeks,
  useDefinitions,
  useEmployeeName,
  useEmployeeSearch,
  useProjectChoices,
  useSaveTemplate,
  useTemplate,
} from './api';
import { ReportsDenied } from './Catalog';
import { useExportRunner, useFailureText } from './Exporting';
import { useTeams } from './lookups';
import { DetailList, DetailRow, RecordNotFound, RecordSkeleton } from './parts';
import { useFiltersText, usePeriodText, useReportText } from './reportText';
import {
  type ActiveFilter,
  type ConfigureValues,
  configureHref,
  enumValues,
  exportBody,
  FORMATS,
  hasParameter,
  type PeriodPreset,
  periodDays,
  periodKind,
  presetRange,
  previewHref,
  RANGE_PRESETS,
  type ReportSettings,
  settingsFromQuery,
  settingsOf,
  periodQuery,
  settingsOfTemplate,
  templateBody,
  valuesOf,
} from './reportView';
import { ScheduleDialog } from './Schedules';

type Query = Record<string, string | string[] | undefined>;

const ALL = 'ALL';
const EXTENSIONS = { XLSX: '.xlsx', CSV: '.csv', PDF: '.pdf' } as const;

/** `/reports/{report}`: the settings of one report, from the address or from a saved template. */
export function ConfigureReport({ reportKey, query }: { reportKey: ReportKey; query: Query }) {
  const t = useTranslations('reports');
  const viewerZone = useTimeZone() ?? 'UTC';
  const definitions = useDefinitions();
  const templateId = typeof query.template === 'string' ? query.template : undefined;
  const template = useTemplate(templateId);

  if (definitions.isPending || (templateId && template.isPending)) {
    return <RecordSkeleton label={t('configure.loading')} />;
  }
  if (definitions.isError) {
    if (definitions.error instanceof ApiError && definitions.error.status === 403) return <ReportsDenied />;
    return (
      <PageBody>
        <PageHeader title={t('title')} />
        <ErrorState
          error={definitions.error}
          onRetry={() => void definitions.refetch()}
          retrying={definitions.isFetching}
        />
      </PageBody>
    );
  }
  const definition = definitions.data.find((item) => item.key === reportKey);
  if (!definition) return <ReportsDenied />;
  if (templateId && template.isError) {
    return (
      <RecordNotFound
        title={t('templates.notFoundTitle')}
        body={t('templates.notFoundBody')}
        backHref={'/reports' as Route}
        backLabel={t('backToReports')}
      />
    );
  }
  const today = todayIn(viewerZone);
  const settings = settingsFromQuery(
    definition,
    template.data && template.data.report === definition.key
      ? { ...settingsOfTemplate(template.data), ...periodQuery(query) }
      : query,
    today,
  );
  return (
    <ConfigureForm
      key={template.data ? `${template.data.id}-${template.data.version}` : 'address'}
      definition={definition}
      settings={settings}
      template={template.data?.report === definition.key ? template.data : undefined}
      onReloadTemplate={() => void template.refetch()}
      today={today}
    />
  );
}

function useConfigureSchema(definition: ReportDefinition) {
  const t = useTranslations('reports.configure.errors');
  return useMemo(() => {
    const kind = periodKind(definition);
    return z
      .object({
        period: z.enum(['THIS_MONTH', 'LAST_MONTH', 'THIS_QUARTER', 'CUSTOM', 'ANY']),
        from: z.string().optional(),
        to: z.string().optional(),
        year: z.string(),
        teamId: z.string().optional(),
        employeeId: z.string().optional(),
        projectId: z.string().optional(),
        search: z.string().max(100, t('searchTooLong')),
        active: z.enum(['ALL', 'ACTIVE', 'INACTIVE']),
        approval: z.enum(['APPROVED_ONLY', 'APPROVED_AND_WAITING', 'ALL_RECORDED']).optional(),
        leaveStatus: z.string().optional(),
        leaveType: z.string().optional(),
        columns: z.array(z.string()),
        format: z.enum(['CSV', 'XLSX', 'PDF']),
        includeTotals: z.boolean(),
      })
      .superRefine((values, ctx) => {
        const needsRange = kind === 'RANGE' || (kind === 'OPTIONAL_RANGE' && values.period !== 'ANY');
        if (needsRange) {
          if (!values.from) ctx.addIssue({ code: 'custom', path: ['from'], message: t('fromRequired') });
          if (!values.to) ctx.addIssue({ code: 'custom', path: ['to'], message: t('toRequired') });
          if (values.from && values.to && values.from > values.to) {
            ctx.addIssue({ code: 'custom', path: ['to'], message: t('toBeforeFrom') });
          } else if (
            values.from &&
            values.to &&
            definition.maxPeriodDays !== undefined &&
            periodDays(values.from, values.to) > definition.maxPeriodDays
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['to'],
              message: t('tooLong', { days: definition.maxPeriodDays }),
            });
          }
        }
        if (values.columns.length === 0) {
          ctx.addIssue({ code: 'custom', path: ['columns'], message: t('noColumns') });
        }
      });
  }, [definition, t]);
}

function ConfigureForm({
  definition,
  settings,
  template,
  onReloadTemplate,
  today,
}: {
  definition: ReportDefinition;
  settings: ReportSettings;
  template: ReportTemplate | undefined;
  onReloadTemplate: () => void;
  today: string;
}) {
  const t = useTranslations('reports');
  const tc = useTranslations('reports.configure');
  const router = useRouter();
  const text = useReportText();
  const periodText = usePeriodText();
  const filtersText = useFiltersText();
  const failure = useFailureText();
  const runner = useExportRunner();
  const saveTemplate = useSaveTemplate();
  const kind = periodKind(definition);
  const schema = useConfigureSchema(definition);
  const defaults = useMemo(() => valuesOf(settings, definition, today), [definition, settings, today]);
  const form = useForm<ConfigureValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const watched = useWatch({ control: form.control });
  const values = { ...defaults, ...watched } as ConfigureValues;
  const current = settingsOf(values, definition, template?.id);
  const [naming, setNaming] = useState<ReportSettings>();
  const [scheduling, setScheduling] = useState<ReportSettings>();
  const [conflict, setConflict] = useState(false);
  const errors = form.formState.errors;

  // The approval weeks follow the settings; typing in the search waits for a pause.
  const search = useDebounced(current.parameters.search ?? '', 300);
  const hasApproval = hasParameter(definition, 'approval');
  const rangeReady =
    current.parameters.from !== undefined &&
    current.parameters.to !== undefined &&
    current.parameters.from <= current.parameters.to;
  const weeks = useApprovalWeeks(
    hasApproval && rangeReady
      ? {
          report: definition.key,
          parameters: { ...current.parameters, ...(search ? { search } : { search: undefined }) },
        }
      : undefined,
  );

  const toSettings = (submitted: ConfigureValues) => settingsOf(submitted, definition, template?.id);
  const preview = form.handleSubmit((submitted) => router.push(previewHref(toSettings(submitted)) as Route));
  const exportNow = form.handleSubmit((submitted) => runner.run(exportBody(toSettings(submitted))));
  const schedule = form.handleSubmit((submitted) => setScheduling(toSettings(submitted)));
  const save = form.handleSubmit((submitted) => {
    const next = toSettings(submitted);
    if (!template) {
      setNaming(next);
      return;
    }
    saveTemplate.mutate(
      { kind: 'update', id: template.id, body: templateBody(next, template.name, template.version) },
      {
        onSuccess: (saved) => notify.success(t('templates.updated', { name: saved.name })),
        onError: (error) => {
          if (error instanceof ApiError && error.isConflict) setConflict(true);
          else notify.error(t('templates.saveFailed', { reason: failure(error) }));
        },
      },
    );
  });

  const scopeParameters = { ...current.parameters };
  delete scopeParameters.approval;
  delete scopeParameters.from;
  delete scopeParameters.to;
  delete scopeParameters.year;

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[{ label: t('title'), href: '/reports' as Route }, { label: text.name(definition.key) }]}
        title={text.name(definition.key)}
        titleExtra={
          template ? <Badge tone="neutral">{t('templates.badge', { name: template.name })}</Badge> : null
        }
        description={tc('description')}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link href={'/reports' as Route}>{tc('cancel')}</Link>
            </Button>
            <Button
              variant="outline"
              icon={<CalendarClock strokeWidth={1.75} />}
              onClick={() => void schedule()}
            >
              {tc('schedule')}
            </Button>
            <Button
              variant="outline"
              icon={<Save strokeWidth={1.75} />}
              loading={saveTemplate.isPending}
              onClick={() => void save()}
            >
              {template ? tc('updateTemplate') : tc('saveTemplate')}
            </Button>
          </>
        }
      />
      <form
        noValidate
        onSubmit={(event) => void preview(event)}
        className="grid items-start gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
      >
        <div className="flex min-w-0 flex-col gap-16">
          {kind === 'RANGE' || kind === 'OPTIONAL_RANGE' ? (
            <FormSection
              title={tc('period.title')}
              description={
                definition.maxPeriodDays !== undefined
                  ? tc('period.descriptionMax', { days: definition.maxPeriodDays })
                  : tc('period.description')
              }
            >
              <Controller
                control={form.control}
                name="period"
                render={({ field }) => {
                  const choose = (next: PeriodPreset) => {
                    field.onChange(next);
                    const range = presetRange(next, today);
                    if (range) {
                      form.setValue('from', range.from, { shouldValidate: form.formState.isSubmitted });
                      form.setValue('to', range.to, { shouldValidate: form.formState.isSubmitted });
                    }
                  };
                  const options = [
                    ...(kind === 'OPTIONAL_RANGE' ? (['ANY'] as const) : []),
                    ...RANGE_PRESETS,
                  ].map((value) => ({ value, label: tc(`period.presets.${value}`) }));
                  // Phones get a select: the presets do not fit side by side below 768 px.
                  return (
                    <>
                      <div className="tablet:hidden">
                        <Select
                          aria-label={tc('period.title')}
                          value={field.value}
                          onValueChange={(next) => choose(next as PeriodPreset)}
                          options={options}
                        />
                      </div>
                      <div className="hidden overflow-x-auto tablet:block">
                        <SegmentedControl
                          aria-label={tc('period.title')}
                          value={field.value}
                          className="whitespace-nowrap"
                          onValueChange={choose}
                          options={options}
                        />
                      </div>
                    </>
                  );
                }}
              />
              {values.period === 'ANY' ? (
                <p className="fga-body-default text-admin-text-tertiary">{tc('period.anyHint')}</p>
              ) : (
                <div className="grid gap-16 tablet:grid-cols-2">
                  {(['from', 'to'] as const).map((name) => (
                    <Field key={name} label={tc(`period.${name}`)} required error={errors[name]?.message}>
                      <Controller
                        control={form.control}
                        name={name}
                        render={({ field }) => (
                          <DatePicker
                            value={field.value}
                            onValueChange={(next) => {
                              field.onChange(next);
                              form.setValue('period', 'CUSTOM');
                            }}
                          />
                        )}
                      />
                    </Field>
                  ))}
                </div>
              )}
            </FormSection>
          ) : null}
          {kind === 'YEAR' ? (
            <FormSection title={tc('year.title')} description={tc('year.description')}>
              <Field label={tc('year.label')} required>
                <Controller
                  control={form.control}
                  name="year"
                  render={({ field }) => {
                    const thisYear = Number(today.slice(0, 4));
                    return (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        className="tablet:max-w-48"
                        options={[thisYear + 1, thisYear, thisYear - 1, thisYear - 2, thisYear - 3].map(
                          (year) => ({
                            value: String(year),
                            label: String(year),
                          }),
                        )}
                      />
                    );
                  }}
                />
              </Field>
            </FormSection>
          ) : null}

          <FormSection title={tc('scope.title')} description={tc('scope.description')}>
            <div className="grid gap-16 tablet:grid-cols-2">
              {hasParameter(definition, 'employeeId') ? (
                <Field label={tc('scope.employee')}>
                  <Controller
                    control={form.control}
                    name="employeeId"
                    render={({ field }) => <EmployeeFilter value={field.value} onChange={field.onChange} />}
                  />
                </Field>
              ) : null}
              {hasParameter(definition, 'teamId') ? (
                <Field label={tc('scope.team')}>
                  <Controller
                    control={form.control}
                    name="teamId"
                    render={({ field }) => <TeamSelect value={field.value} onChange={field.onChange} />}
                  />
                </Field>
              ) : null}
              {hasParameter(definition, 'projectId') ? (
                <Field label={tc('scope.project')}>
                  <Controller
                    control={form.control}
                    name="projectId"
                    render={({ field }) => <ProjectSelect value={field.value} onChange={field.onChange} />}
                  />
                </Field>
              ) : null}
              {hasParameter(definition, 'active') ? (
                <Field label={tc('scope.active')}>
                  <Controller
                    control={form.control}
                    name="active"
                    render={({ field }) => (
                      <Select<ActiveFilter>
                        value={field.value}
                        onValueChange={field.onChange}
                        options={(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((value) => ({
                          value,
                          label: tc(`scope.activeOptions.${value}`),
                        }))}
                      />
                    )}
                  />
                </Field>
              ) : null}
              {(['leaveType', 'leaveStatus'] as const)
                .filter((name) => hasParameter(definition, name))
                .map((name) => (
                  <Field key={name} label={tc(`scope.${name}`)}>
                    <Controller
                      control={form.control}
                      name={name}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ALL}
                          onValueChange={(next) => field.onChange(next === ALL ? undefined : next)}
                          options={[
                            { value: ALL, label: tc('scope.any') },
                            ...enumValues(definition, name).map((value) => ({
                              value,
                              label: text.valueLabel(name === 'leaveType' ? 'leaveType' : 'status', value),
                            })),
                          ]}
                        />
                      )}
                    />
                  </Field>
                ))}
              {hasParameter(definition, 'search') ? (
                <Field
                  label={tc('scope.search')}
                  optional
                  hint={tc('scope.searchHint')}
                  error={errors.search?.message}
                >
                  <Input {...form.register('search')} maxLength={100} autoComplete="off" />
                </Field>
              ) : null}
            </div>
          </FormSection>

          {hasApproval ? (
            <FormSection title={tc('approval.title')} description={tc('approval.description')}>
              <Controller
                control={form.control}
                name="approval"
                render={({ field }) => (
                  <ApprovalOptions value={field.value} onChange={field.onChange} weeks={weeks.data} />
                )}
              />
              {!rangeReady ? null : weeks.isPending ? (
                <div role="status" aria-label={tc('approval.loading')}>
                  <Skeleton className="h-48 w-full" />
                </div>
              ) : weeks.isError ? (
                <p role="alert" className="fga-body-default text-status-danger-text">
                  {tc('approval.failed', { reason: failure(weeks.error) })}
                </p>
              ) : (
                <WeekNotice weeks={weeks.data} />
              )}
            </FormSection>
          ) : null}

          <FormSection title={tc('columns.title')} description={tc('columns.description')}>
            <Controller
              control={form.control}
              name="columns"
              render={({ field }) => {
                const checked = new Set(field.value);
                const all = definition.columns.map((column) => column.key);
                return (
                  <fieldset className="flex flex-col gap-12" aria-describedby="report-columns-error">
                    <legend className="sr-only">{tc('columns.title')}</legend>
                    <div className="flex flex-wrap gap-8">
                      <Button variant="ghost" size="small" onClick={() => field.onChange(all)}>
                        {tc('columns.all')}
                      </Button>
                      <Button variant="ghost" size="small" onClick={() => field.onChange([])}>
                        {tc('columns.none')}
                      </Button>
                    </div>
                    <div className="grid gap-x-16 gap-y-8 tablet:grid-cols-2 desktop:grid-cols-3">
                      {definition.columns.map((column) => (
                        <Checkbox
                          key={column.key}
                          checked={checked.has(column.key)}
                          label={text.column(column.key)}
                          onCheckedChange={(on) =>
                            field.onChange(all.filter((key) => (key === column.key ? on : checked.has(key))))
                          }
                        />
                      ))}
                    </div>
                    {errors.columns?.message ? (
                      <p id="report-columns-error" role="alert" className="fga-label text-status-danger-text">
                        {errors.columns.message}
                      </p>
                    ) : null}
                  </fieldset>
                );
              }}
            />
          </FormSection>

          <FormSection title={tc('format.title')} description={tc('format.description')}>
            <Controller
              control={form.control}
              name="format"
              render={({ field }) => (
                <RadioGroup
                  aria-label={tc('format.title')}
                  value={field.value}
                  onValueChange={field.onChange}
                  options={FORMATS.filter((value) => definition.formats.includes(value)).map((value) => ({
                    value,
                    label: (
                      <span className="flex flex-col">
                        <span>{text.formatName(value)}</span>
                        <span className="fga-caption text-admin-text-tertiary">
                          {text.formatHint(value, definition.key)}
                        </span>
                      </span>
                    ),
                  }))}
                />
              )}
            />
            <Controller
              control={form.control}
              name="includeTotals"
              render={({ field }) => (
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  label={tc('format.totals')}
                />
              )}
            />
          </FormSection>
        </div>

        <aside className="laptop:sticky laptop:top-24">
          <Card title={tc('summary.title')}>
            <div className="flex flex-col gap-16">
              <DetailList>
                <DetailRow label={tc('summary.report')}>{text.name(definition.key)}</DetailRow>
                {kind !== 'NONE' ? (
                  <DetailRow label={tc('summary.period')}>
                    <span className="tabular-nums">{periodText(current.parameters)}</span>
                  </DetailRow>
                ) : null}
                <DetailRow label={tc('summary.scope')}>{filtersText(scopeParameters)}</DetailRow>
                {current.parameters.approval ? (
                  <DetailRow label={tc('summary.approval')}>
                    {text.approval(current.parameters.approval)}
                  </DetailRow>
                ) : null}
                {hasApproval && rangeReady && weeks.data ? (
                  <DetailRow label={tc('summary.timesheets')}>
                    <span className="tabular-nums">
                      {tc('summary.timesheetsValue', {
                        count: weeks.data.includedTimesheets,
                        total: weeks.data.timesheets,
                      })}
                    </span>
                  </DetailRow>
                ) : null}
                <DetailRow label={tc('summary.columns')}>
                  <span className="tabular-nums">
                    {tc('summary.columnsValue', {
                      count: values.columns.length,
                      total: definition.columns.length,
                    })}
                  </span>
                </DetailRow>
                <DetailRow label={tc('summary.format')}>
                  {`${text.formatName(values.format)} (${EXTENSIONS[values.format]})`}
                </DetailRow>
                <DetailRow label={tc('summary.totals')}>
                  {values.includeTotals ? tc('summary.totalsYes') : tc('summary.totalsNo')}
                </DetailRow>
              </DetailList>
              <div className="flex flex-col gap-8">
                <Button type="submit" variant="primary" icon={<Eye strokeWidth={1.75} />}>
                  {tc('preview')}
                </Button>
                <Button
                  variant="outline"
                  icon={<Download strokeWidth={1.75} />}
                  loading={runner.starting}
                  onClick={() => void exportNow()}
                >
                  {tc('exportNow')}
                </Button>
              </div>
            </div>
          </Card>
        </aside>
      </form>
      {runner.dialog}
      {naming ? (
        <TemplateDialog
          settings={naming}
          onClose={() => setNaming(undefined)}
          onSaved={(saved) => router.replace(configureHref({ ...naming, template: saved.id }) as Route)}
        />
      ) : null}
      {scheduling ? (
        <ScheduleDialog definition={definition} base={scheduling} onClose={() => setScheduling(undefined)} />
      ) : null}
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        onReload={() => {
          setConflict(false);
          onReloadTemplate();
        }}
        title={t('templates.conflictTitle')}
        description={t('templates.conflictBody')}
      />
    </PageBody>
  );
}

function TeamSelect({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const tc = useTranslations('reports.configure.scope');
  const teams = useTeams();
  const items = teams.data?.items ?? [];
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
      disabled={teams.isPending}
      invalid={teams.isError}
      options={[
        { value: ALL, label: tc('allTeams') },
        ...items.map((team) => ({ value: team.id, label: team.name })),
      ]}
    />
  );
}

function ProjectSelect({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const tc = useTranslations('reports.configure.scope');
  const projects = useProjectChoices(true);
  const items = projects.data?.items ?? [];
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
      disabled={projects.isPending}
      invalid={projects.isError}
      options={[
        { value: ALL, label: tc('allProjects') },
        ...items.map((project) => ({ value: project.id, label: `${project.code} · ${project.name}` })),
      ]}
    />
  );
}

/** One employee or everyone: a search in a popover, the chosen name in the field. */
function EmployeeFilter({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const tc = useTranslations('reports.configure.scope');
  const errorMessage = useErrorMessage();
  const control = useFieldControl();
  const chosen = useEmployeeName(value);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 200);
  const results = useEmployeeSearch(search);
  const label = !value
    ? tc('allEmployees')
    : chosen.data
      ? `${chosen.data.name} · ${chosen.data.employeeNumber}`
      : chosen.isError
        ? tc('oneEmployee')
        : tc('loadingEmployee');

  return (
    <div className="flex items-center gap-8">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            id={control.id}
            aria-describedby={control.describedBy}
            className={cn(
              controlClasses(),
              'flex min-w-0 flex-1 items-center justify-between gap-8 text-left',
            )}
          >
            <span className="truncate">{label}</span>
            <ChevronDown
              aria-hidden
              strokeWidth={1.75}
              className="size-16 shrink-0 text-admin-text-tertiary"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent label={tc('employee')} align="start" className="flex w-menu flex-col gap-8 p-8">
          <SearchInput
            value={text}
            onValueChange={setText}
            placeholder={tc('searchEmployee')}
            aria-label={tc('searchEmployee')}
            autoFocus
          />
          {search.length < 2 ? (
            <p className="px-4 fga-caption text-admin-text-tertiary">{tc('typeToSearch')}</p>
          ) : results.isPending ? (
            <p
              role="status"
              className="flex items-center gap-8 px-4 fga-body-default text-admin-text-tertiary"
            >
              <Spinner />
              {tc('searching')}
            </p>
          ) : results.isError ? (
            <p role="alert" className="px-4 fga-body-default text-status-danger-text">
              {errorMessage(results.error)}
            </p>
          ) : results.data.items.length === 0 ? (
            <p className="px-4 fga-body-default text-admin-text-tertiary">{tc('noMatches')}</p>
          ) : (
            <ul className="flex flex-col">
              {results.data.items.map((employee) => (
                <li key={employee.id}>
                  <button
                    type="button"
                    aria-pressed={employee.id === value}
                    onClick={() => {
                      onChange(employee.id);
                      setOpen(false);
                      setText('');
                    }}
                    className="flex w-full items-center justify-between gap-8 rounded-cell px-6 py-6 text-left fga-body-default text-text-primary outline-none hover:bg-surface-sunken focus-visible:shadow-focus-ring aria-pressed:bg-surface-sunken"
                  >
                    <span className="truncate">{employee.displayName}</span>
                    <span className="shrink-0 fga-caption text-admin-text-tertiary tabular-nums">
                      {employee.employeeNumber}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      {value ? (
        <Button
          variant="ghost"
          size="small"
          icon={<X strokeWidth={1.75} />}
          onClick={() => onChange(undefined)}
        >
          {tc('clearEmployee')}
        </Button>
      ) : null}
    </div>
  );
}

/** "Save as template": a name for the current settings. */
function TemplateDialog({
  settings,
  onClose,
  onSaved,
}: {
  settings: ReportSettings;
  onClose: () => void;
  onSaved: (template: ReportTemplate) => void;
}) {
  const t = useTranslations('reports.templates');
  const fieldMessage = useFieldErrorMessage();
  const failure = useFailureText();
  const save = useSaveTemplate();
  const schema = useMemo(
    () => z.object({ name: z.string().trim().min(1, t('nameRequired')).max(100, t('nameTooLong')) }),
    [t],
  );
  const form = useForm<{ name: string }>({ resolver: zodResolver(schema), defaultValues: { name: '' } });
  const submit = form.handleSubmit((values) =>
    save.mutate(
      { kind: 'create', body: templateBody(settings, values.name) },
      {
        onSuccess: (saved) => {
          notify.success(t('saved', { name: saved.name }));
          onClose();
          onSaved(saved);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.fieldErrors.some((item) => item.field === 'name')) {
            const duplicate = error.fieldErrors.some(
              (item) => item.field === 'name' && item.code === 'NOT_ALLOWED',
            );
            if (duplicate) form.setError('name', { type: 'server', message: t('nameTaken') });
            else applyFieldErrors(error, form.setError, fieldMessage, ['name']);
            return;
          }
          notify.error(t('saveFailed', { reason: failure(error) }));
        },
      },
    ),
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('saveTitle')}
      subtitle={t('saveSubtitle')}
      busy={save.isPending}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            {t('cancel')}
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={() => void submit()}>
            {t('save')}
          </Button>
        </>
      }
    >
      <form noValidate onSubmit={(event) => void submit(event)}>
        <Field label={t('name')} required error={form.formState.errors.name?.message}>
          <Input {...form.register('name')} maxLength={100} autoComplete="off" autoFocus />
        </Field>
      </form>
    </Dialog>
  );
}
