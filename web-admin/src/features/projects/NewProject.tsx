'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Card } from '@/components/data/Card';
import { DatePicker } from '@/components/date/DatePicker';
import { todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox } from '@/components/form/Choice';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { type TeamSummary, useTeams } from '@/features/reports/lookups';
import { DetailList, DetailRow } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import { type NewProjectResult, useCreateProject } from './api';
import { duplicateField } from './dialogs';
import {
  JobSiteFields,
  jobSiteBody,
  jobSiteDefaults,
  type JobSiteValues,
  optionalText,
  ProjectFields,
  projectDefaults,
  type ProjectValues,
  useJobSiteSchema,
  useProjectSchema,
} from './fields';
import { useTimeline } from './useTimeline';

/** Most job sites one new project takes; more are added on the project page. */
const MAX_NEW_SITES = 10;

const PROJECT_FIELDS = ['name', 'code', 'clientName', 'description', 'startsOn', 'endsOn'] as const;
type ProjectField = (typeof PROJECT_FIELDS)[number];

function isProjectField(field: string): field is ProjectField {
  return (PROJECT_FIELDS as readonly string[]).includes(field);
}

interface TeamPick {
  teamId: string;
  validFrom: string;
}

interface Values {
  project: ProjectValues;
  jobSites: JobSiteValues[];
  teams: TeamPick[];
}

/** New project (11): the project, its first job sites and the teams that work there, created in one go. */
export function NewProject() {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('projects.manage')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('projects')}>{t('new.denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <NewProjectForm />;
}

function NewProjectForm() {
  const t = useTranslations('projects');
  const tNav = useTranslations('shell.nav');
  const router = useRouter();
  const timeZone = useTimeZone() ?? 'UTC';
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const create = useCreateProject();
  const teams = useTeams();
  const projectSchema = useProjectSchema({ withCode: true });
  const siteSchema = useJobSiteSchema();
  const [error, setError] = useState<unknown>();
  const [partial, setPartial] = useState<NewProjectResult>();
  const today = todayIn(timeZone);

  const schema = useMemo(
    () =>
      z.object({
        project: projectSchema,
        jobSites: z.array(siteSchema).max(MAX_NEW_SITES),
        teams: z.array(
          z.object({ teamId: z.string(), validFrom: z.string().min(1, t('assign.fromRequired')) }),
        ),
      }),
    [projectSchema, siteSchema, t],
  );
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { project: projectDefaults(), jobSites: [jobSiteDefaults()], teams: [] },
  });
  const sites = useFieldArray({ control: form.control, name: 'jobSites' });
  const { errors, submitCount } = form.formState;
  const [project, jobSites, chosenTeams] = useWatch({
    control: form.control,
    name: ['project', 'jobSites', 'teams'],
  });
  const teamNames = useMemo(
    () => Object.fromEntries((teams.data?.items ?? []).map((team) => [team.id, team.name])),
    [teams.data],
  );
  const busy = create.isPending || partial !== undefined;

  const submit = form.handleSubmit((input) => {
    setError(undefined);
    create.mutate(
      {
        teamNames,
        input: {
          project: {
            code: input.project.code.trim(),
            name: input.project.name.trim(),
            clientName: optionalText(input.project.clientName),
            description: optionalText(input.project.description),
            status: input.project.status,
            startsOn: input.project.startsOn,
            endsOn: input.project.endsOn,
          },
          jobSites: input.jobSites.map(jobSiteBody),
          teams: input.teams.map((team) => ({ teamId: team.teamId, validFrom: team.validFrom })),
        },
      },
      {
        onSuccess: (result) => {
          if (result.failed.length > 0) {
            setPartial(result);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          notify.success(
            t('toast.created', {
              name: result.project.name,
              sites: result.jobSites.length,
              teams: result.teams.length,
            }),
            {
              label: t('toast.openProject'),
              onClick: () => router.push(recordRoutes.project(result.project.id)),
            },
          );
          router.push('/projects' as Route);
        },
        onError: (failure) => {
          const field = duplicateField(failure);
          if (field === 'code') {
            form.setError('project.code', { type: 'server', message: t('form.codeTaken') });
            return;
          }
          if (failure instanceof ApiError && failure.code === 'VALIDATION_FAILED') {
            let matched = false;
            for (const item of failure.fieldErrors) {
              const name = item.field;
              if (!isProjectField(name)) continue;
              form.setError(`project.${name}`, { type: 'server', message: fieldMessage(item.code) });
              matched = true;
            }
            if (matched) return;
          }
          setError(failure);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
      },
    );
  });

  const defaultFrom = project.startsOn && project.startsOn > today ? project.startsOn : today;
  const invalid = submitCount > 0 && Object.keys(errors).length > 0;

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[{ label: tNav('projects'), href: '/projects' as Route }, { label: t('new.title') }]}
        title={t('new.title')}
        description={t('new.description')}
        actions={
          <>
            <Button asChild variant="ghost" size="large">
              <Link href={'/projects' as Route}>{t('actions.cancel')}</Link>
            </Button>
            <Button
              type="submit"
              form="new-project-form"
              variant="primary"
              size="large"
              loading={create.isPending}
              disabled={partial !== undefined}
            >
              <Check aria-hidden strokeWidth={1.75} />
              {t('new.create')}
            </Button>
          </>
        }
      />
      {partial ? (
        <Banner
          tone="warning"
          title={t('new.partialTitle', { name: partial.project.name })}
          actions={
            <Button variant="primary" onClick={() => router.push(recordRoutes.project(partial.project.id))}>
              {t('toast.openProject')}
            </Button>
          }
        >
          <span className="flex flex-col gap-4">
            <span>{t('new.partialBody')}</span>
            <ul className="flex list-disc flex-col gap-2 pl-16">
              {partial.failed.map((item) => (
                <li key={`${item.kind}-${item.label}`}>
                  {t(item.kind === 'jobSite' ? 'new.failedSite' : 'new.failedTeam', {
                    name: item.label,
                    reason: errorMessage(item.error),
                  })}
                </li>
              ))}
            </ul>
          </span>
        </Banner>
      ) : null}
      {error ? (
        <Banner tone="danger" title={t('new.failed')}>
          {errorMessage(error)}
        </Banner>
      ) : null}
      {invalid ? <Banner tone="danger" title={t('new.invalid')} /> : null}
      <form
        id="new-project-form"
        noValidate
        onSubmit={(event) => void submit(event)}
        className="grid items-start gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
      >
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-16">
          <Section number={1} title={t('new.projectTitle')} description={t('new.projectDescription')}>
            <Controller
              control={form.control}
              name="project"
              render={({ field }) => (
                <ProjectFields
                  value={field.value}
                  onChange={field.onChange}
                  errors={errors.project}
                  withCode
                  disabled={busy}
                />
              )}
            />
          </Section>
          <Section number={2} title={t('new.sitesTitle')} description={t('new.sitesDescription')}>
            <div className="flex flex-col gap-24">
              {sites.fields.length === 0 ? (
                <p className="fga-body-default text-admin-text-secondary">{t('new.noSites')}</p>
              ) : null}
              {sites.fields.map((item, index) => (
                <div
                  key={item.id}
                  className={cn(
                    'flex flex-col gap-12',
                    index > 0 && 'border-t border-admin-border-default pt-24',
                  )}
                >
                  <div className="flex items-center justify-between gap-12">
                    <h3 className="fga-body-strong text-text-primary">
                      {t('new.siteNumber', { number: index + 1 })}
                    </h3>
                    <IconButton
                      label={t('new.removeSite', { number: index + 1 })}
                      icon={<Trash2 strokeWidth={1.75} />}
                      onClick={() => sites.remove(index)}
                      disabled={busy}
                    />
                  </div>
                  <Controller
                    control={form.control}
                    name={`jobSites.${index}`}
                    render={({ field }) => (
                      <JobSiteFields
                        value={field.value}
                        onChange={field.onChange}
                        errors={errors.jobSites?.[index]}
                        disabled={busy}
                      />
                    )}
                  />
                </div>
              ))}
              {sites.fields.length < MAX_NEW_SITES ? (
                <div>
                  <Button variant="ghost" onClick={() => sites.append(jobSiteDefaults())} disabled={busy}>
                    <Plus aria-hidden strokeWidth={1.75} />
                    {sites.fields.length === 0 ? t('new.addSite') : t('new.addAnotherSite')}
                  </Button>
                </div>
              ) : null}
            </div>
          </Section>
          <Section number={3} title={t('new.teamsTitle')} description={t('new.teamsDescription')}>
            <Controller
              control={form.control}
              name="teams"
              render={({ field }) => (
                <TeamPicker
                  teams={teams}
                  value={field.value}
                  onChange={field.onChange}
                  defaultFrom={defaultFrom}
                  errors={errors.teams}
                  disabled={busy}
                />
              )}
            />
          </Section>
        </fieldset>
        <Summary values={{ project, jobSites, teams: chosenTeams }} teamList={teams.data?.items ?? []} />
      </form>
    </PageBody>
  );
}

function Section({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card as="section">
      <div className="grid gap-16 desktop:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] desktop:gap-24">
        <div className="flex gap-12 desktop:flex-col desktop:gap-6">
          <span
            aria-hidden
            className="flex size-24 shrink-0 items-center justify-center rounded-full bg-surface-sunken fga-label text-text-primary tabular-nums"
          >
            {number}
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="fga-heading-section text-text-primary">{title}</h2>
            <p className="fga-caption text-admin-text-tertiary">{description}</p>
          </div>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </Card>
  );
}

function TeamPicker({
  teams,
  value,
  onChange,
  defaultFrom,
  errors,
  disabled,
}: {
  teams: ReturnType<typeof useTeams>;
  value: TeamPick[];
  onChange: (value: TeamPick[]) => void;
  defaultFrom: string;
  errors?: { [index: number]: { validFrom?: { message?: string } } | undefined };
  disabled: boolean;
}) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  if (teams.isPending) {
    return (
      <div role="status" aria-label={t('assign.loadingTeams')} className="flex flex-col gap-8">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  }
  if (teams.isError) {
    return (
      <Banner
        tone="danger"
        title={t('assign.teamsFailed')}
        actions={<Button onClick={() => void teams.refetch()}>{t('actions.retry')}</Button>}
      >
        {errorMessage(teams.error)}
      </Banner>
    );
  }
  if (teams.data.items.length === 0) {
    return <p className="fga-body-default text-admin-text-secondary">{t('new.noTeams')}</p>;
  }
  const picked = new Map(value.map((pick, index) => [pick.teamId, index]));
  return (
    <div className="flex flex-col gap-12">
      <p className="fga-caption text-admin-text-tertiary">{t('new.teamsHint')}</p>
      <ul className="flex flex-col divide-y divide-admin-border-default rounded-card border border-admin-border-default">
        {teams.data.items.map((team) => {
          const index = picked.get(team.id);
          const pick = index === undefined ? undefined : value[index];
          const error = index === undefined ? undefined : errors?.[index]?.validFrom?.message;
          return (
            <li
              key={team.id}
              className={cn(
                'flex flex-col gap-8 px-12 py-8 tablet:flex-row tablet:items-center tablet:justify-between',
                pick && 'bg-admin-surface-subtle',
              )}
            >
              <div className="flex min-w-0 items-start gap-8">
                <Checkbox
                  checked={Boolean(pick)}
                  onCheckedChange={(checked) =>
                    onChange(
                      checked
                        ? [...value, { teamId: team.id, validFrom: defaultFrom }]
                        : value.filter((item) => item.teamId !== team.id),
                    )
                  }
                  label={<TeamLabel team={team} />}
                  disabled={disabled}
                />
              </div>
              {pick ? (
                <div className="flex flex-col gap-4 pl-24 tablet:items-end tablet:pl-0">
                  <div className="flex items-center gap-8">
                    <span className="fga-caption text-admin-text-tertiary">{t('new.startsHere')}</span>
                    <DatePicker
                      aria-label={t('new.startsHereFor', { team: team.name })}
                      value={pick.validFrom || undefined}
                      onValueChange={(next) =>
                        onChange(
                          value.map((item) =>
                            item.teamId === team.id ? { ...item, validFrom: next } : item,
                          ),
                        )
                      }
                      disabled={disabled}
                      className="w-[10rem]"
                    />
                  </div>
                  {error ? <p className="fga-label text-status-danger-text">{error}</p> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TeamLabel({ team }: { team: TeamSummary }) {
  const t = useTranslations('projects');
  const lead = team.supervisors.map((person) => person.displayName).join(', ');
  return (
    <span className="flex min-w-0 flex-col">
      <span className="fga-body-strong text-text-primary">{team.name}</span>
      <span className="fga-caption text-admin-text-tertiary">
        {[lead || undefined, t('teams.members', { count: team.memberCount })].filter(Boolean).join(' · ')}
      </span>
    </span>
  );
}

function Summary({ values, teamList }: { values: Values; teamList: readonly TeamSummary[] }) {
  const t = useTranslations('projects');
  const timeline = useTimeline();
  const span = timeline(values.project);
  const siteNames = values.jobSites.map((site) => site.name.trim()).filter(Boolean);
  const chosen = values.teams
    .map((pick) => teamList.find((team) => team.id === pick.teamId))
    .filter((team): team is TeamSummary => team !== undefined);
  const dash = <span className="text-admin-text-tertiary">{t('new.summaryEmpty')}</span>;
  return (
    <Card
      as="div"
      title={t('new.summaryTitle')}
      className="laptop:sticky laptop:top-[calc(var(--spacing-top-bar)+var(--spacing-16))]"
    >
      <DetailList>
        <DetailRow label={t('new.summaryProject')}>{values.project.name.trim() || dash}</DetailRow>
        <DetailRow label={t('new.summaryCode')}>{values.project.code.trim() || dash}</DetailRow>
        <DetailRow label={t('new.summaryClient')}>{values.project.clientName.trim() || dash}</DetailRow>
        <DetailRow label={t('new.summaryStatus')}>{t(`status.${values.project.status}`)}</DetailRow>
        <DetailRow label={t('new.summaryTimeline')}>{span?.line ?? dash}</DetailRow>
        <DetailRow label={t('new.summarySites')}>
          {siteNames.length > 0 ? siteNames.join(', ') : dash}
        </DetailRow>
        <DetailRow label={t('new.summaryTeams')}>
          {chosen.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {chosen.map((team) => (
                <li key={team.id}>
                  {team.name}{' '}
                  <span className="text-admin-text-tertiary">
                    {t('new.summaryMembers', { count: team.memberCount })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            dash
          )}
        </DetailRow>
      </DetailList>
      <p className="mt-12 fga-caption text-admin-text-tertiary">
        {values.project.status === 'ACTIVE' ? t('new.summaryInApp') : t('new.summaryNotInApp')}
      </p>
    </Card>
  );
}
