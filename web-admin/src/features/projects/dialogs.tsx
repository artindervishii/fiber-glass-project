'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, Check, RotateCcw } from 'lucide-react';
import { useTimeZone, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Select } from '@/components/form/Select';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { useFormat } from '@/features/reports/format';
import { useTeams } from '@/features/reports/lookups';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import {
  type JobSite,
  type Project,
  type ProjectStatus,
  projectKeys,
  siteUpdateOf,
  type TeamAssignment,
  updateOf,
  useAssignTeam,
  useRemoveTeam,
  useSaveJobSite,
  useUpdateProject,
} from './api';
import {
  JobSiteFields,
  jobSiteBody,
  jobSiteDefaults,
  type JobSiteValues,
  OptionalDate,
  optionalText,
  ProjectFields,
  projectDefaults,
  type ProjectValues,
  useJobSiteSchema,
  useProjectSchema,
} from './fields';

/** A 409 about the record's version (someone saved first), as opposed to a duplicate name or code. */
export function isVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.isConflict && error.fieldErrors.length === 0;
}

/** A 409 naming a field: the value is already used (a project reference, a site name in the project). */
export function duplicateField(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || !error.isConflict) return undefined;
  return error.fieldErrors[0]?.field;
}

const EDIT_FORM = 'project-edit-form';

export function EditProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const update = useUpdateProject(project.id);
  const schema = useProjectSchema({ withCode: false });
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<unknown>();
  const form = useForm<{ project: ProjectValues }>({
    resolver: zodResolver(z.object({ project: schema })),
    defaultValues: { project: projectDefaults(project) },
  });

  const submit = form.handleSubmit(({ project: values }) => {
    setError(undefined);
    update.mutate(
      updateOf(project, {
        name: values.name.trim(),
        clientName: optionalText(values.clientName),
        description: optionalText(values.description),
        status: values.status,
        startsOn: values.startsOn,
        endsOn: values.endsOn,
      }),
      {
        onSuccess: (saved) => {
          notify.success(t('toast.saved', { name: saved.name }));
          onClose();
        },
        onError: (failure) => {
          if (isVersionConflict(failure)) setConflict(true);
          else setError(failure);
        },
      },
    );
  });

  return (
    <>
      <Dialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        size="wide"
        busy={update.isPending}
        title={t('edit.title')}
        subtitle={project.code}
        footer={
          <>
            <Button onClick={onClose} disabled={update.isPending}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={EDIT_FORM} variant="primary" loading={update.isPending}>
              {t('edit.save')}
            </Button>
          </>
        }
      >
        <form
          id={EDIT_FORM}
          noValidate
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-16"
        >
          {error ? (
            <Banner tone="danger" title={t('edit.failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <Controller
            control={form.control}
            name="project"
            render={({ field }) => (
              <ProjectFields
                value={field.value}
                onChange={field.onChange}
                errors={form.formState.errors.project}
                withCode={false}
                disabled={update.isPending}
              />
            )}
          />
        </form>
      </Dialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          void queryClient.invalidateQueries({ queryKey: projectKeys.one(project.id) });
          onClose();
        }}
        title={t('conflict.title')}
        description={t('conflict.body')}
      />
    </>
  );
}

/** Archive (11 · Archive dialog): the project leaves the lists and the app; its records stay. */
export function ArchiveProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const t = useTranslations('projects');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const update = useUpdateProject(project.id);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<unknown>();

  function archive() {
    setError(undefined);
    update.mutate(updateOf(project, { status: 'ARCHIVED' }), {
      onSuccess: () => {
        notify.success(t('toast.archived', { name: project.name }));
        onClose();
      },
      onError: (failure) => {
        if (isVersionConflict(failure)) setConflict(true);
        else setError(failure);
      },
    });
  }

  const points = [t('archive.keepsRecords'), t('archive.leavesApp'), t('archive.restorable')];
  return (
    <>
      <ConfirmDialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        icon={<Archive strokeWidth={1.75} />}
        title={t('archive.title', { name: project.name })}
        subtitle={[
          project.code,
          t(`status.${project.status}`),
          project.endsOn ? t('archive.endsOn', { date: format.date(project.endsOn) }) : undefined,
        ]
          .filter(Boolean)
          .join(' · ')}
        confirmLabel={t('archive.confirm')}
        onConfirm={archive}
        pending={update.isPending}
      >
        <div className="flex flex-col gap-12">
          {error ? (
            <Banner tone="danger" title={t('archive.failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <ul className="flex flex-col gap-8">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-8 fga-body-default text-text-primary">
                <Check
                  aria-hidden
                  className="mt-2 size-16 shrink-0 text-status-success-text"
                  strokeWidth={2}
                />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </ConfirmDialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          void queryClient.invalidateQueries({ queryKey: projectKeys.all });
          onClose();
        }}
        title={t('conflict.title')}
        description={t('conflict.body')}
      />
    </>
  );
}

export function RestoreProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const update = useUpdateProject(project.id);
  const [status, setStatus] = useState<Exclude<ProjectStatus, 'ARCHIVED'>>('COMPLETED');
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<unknown>();

  function restore() {
    setError(undefined);
    update.mutate(updateOf(project, { status }), {
      onSuccess: () => {
        notify.success(t('toast.restored', { name: project.name }));
        onClose();
      },
      onError: (failure) => {
        if (isVersionConflict(failure)) setConflict(true);
        else setError(failure);
      },
    });
  }

  return (
    <>
      <ConfirmDialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        icon={<RotateCcw strokeWidth={1.75} />}
        title={t('restore.title', { name: project.name })}
        subtitle={project.code}
        confirmLabel={t('restore.confirm')}
        onConfirm={restore}
        pending={update.isPending}
      >
        <div className="flex flex-col gap-12">
          {error ? (
            <Banner tone="danger" title={t('restore.failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <Field label={t('restore.status')} hint={t('form.statusHint')}>
            <Select
              value={status}
              onValueChange={setStatus}
              options={(['PLANNED', 'ACTIVE', 'COMPLETED'] as const).map((value) => ({
                value,
                label: t(`status.${value}`),
              }))}
            />
          </Field>
        </div>
      </ConfirmDialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          void queryClient.invalidateQueries({ queryKey: projectKeys.all });
          onClose();
        }}
        title={t('conflict.title')}
        description={t('conflict.body')}
      />
    </>
  );
}

const SITE_FORM = 'job-site-form';

/** Add a job site to the project, or change one (address, pin, active). */
export function JobSiteDialog({
  projectId,
  site,
  onClose,
  onSaved,
}: {
  projectId: string;
  /** The site to change; absent to add one. */
  site?: JobSite;
  onClose: () => void;
  onSaved?: (site: JobSite) => void;
}) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const save = useSaveJobSite(projectId);
  const schema = useJobSiteSchema();
  const [active, setActive] = useState(site?.active ?? true);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<unknown>();
  const form = useForm<{ site: JobSiteValues }>({
    resolver: zodResolver(z.object({ site: schema })),
    defaultValues: { site: jobSiteDefaults(site) },
  });

  const submit = form.handleSubmit(({ site: values }) => {
    setError(undefined);
    const body = jobSiteBody(values);
    save.mutate(
      site
        ? {
            kind: 'update',
            jobSiteId: site.id,
            body: { ...siteUpdateOf(site, {}), ...body, active, version: site.version },
          }
        : { kind: 'create', body },
      {
        onSuccess: (saved) => {
          notify.success(
            site ? t('toast.siteSaved', { name: saved.name }) : t('toast.siteAdded', { name: saved.name }),
          );
          onSaved?.(saved);
          onClose();
        },
        onError: (failure) => {
          if (isVersionConflict(failure)) {
            setConflict(true);
          } else if (duplicateField(failure) === 'name') {
            form.setError('site.name', { type: 'server', message: t('siteForm.nameTaken') });
          } else {
            setError(failure);
          }
        },
      },
    );
  });

  return (
    <>
      <Dialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        size="wide"
        busy={save.isPending}
        title={site ? t('siteDialog.editTitle') : t('siteDialog.newTitle')}
        subtitle={site ? site.name : t('siteDialog.newSubtitle')}
        footer={
          <>
            <Button onClick={onClose} disabled={save.isPending}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={SITE_FORM} variant="primary" loading={save.isPending}>
              {site ? t('siteDialog.save') : t('siteDialog.add')}
            </Button>
          </>
        }
      >
        <form
          id={SITE_FORM}
          noValidate
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-16"
        >
          {error ? (
            <Banner tone="danger" title={t('siteDialog.failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <Controller
            control={form.control}
            name="site"
            render={({ field }) => (
              <JobSiteFields
                value={field.value}
                onChange={field.onChange}
                errors={form.formState.errors.site}
                disabled={save.isPending}
                autoFocus={!site}
              />
            )}
          />
          {site ? (
            <div className="flex flex-col gap-2">
              <Switch checked={active} onCheckedChange={setActive} label={t('siteDialog.active')} />
              <p className="fga-caption text-admin-text-tertiary">{t('siteDialog.activeHint')}</p>
            </div>
          ) : null}
        </form>
      </Dialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          void queryClient.invalidateQueries({ queryKey: projectKeys.all });
          onClose();
        }}
        title={t('conflict.siteTitle')}
        description={t('conflict.body')}
      />
    </>
  );
}

const ALL_SITES = 'ALL';
const ASSIGN_FORM = 'assign-team-form';

/** Assign a team to the project (all its job sites or one) for a period; every member follows. */
export function AssignTeamDialog({
  project,
  sites,
  assigned,
  onClose,
}: {
  project: Project;
  sites: readonly JobSite[];
  /** Teams already on the project, marked in the list (the backend refuses overlapping periods). */
  assigned: readonly TeamAssignment[];
  onClose: () => void;
}) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const timeZone = useTimeZone() ?? 'UTC';
  const teams = useTeams();
  const assign = useAssignTeam(project.id);
  const [error, setError] = useState<unknown>();
  const today = todayIn(timeZone);
  const defaultFrom = project.startsOn && project.startsOn > today ? project.startsOn : today;

  const schema = useMemo(
    () =>
      z
        .object({
          teamId: z.string().min(1, t('assign.teamRequired')),
          site: z.string(),
          validFrom: z.string({ error: t('assign.fromRequired') }).min(1, t('assign.fromRequired')),
          validTo: z.string().optional(),
        })
        .refine((values) => !values.validTo || values.validTo >= values.validFrom, {
          path: ['validTo'],
          message: t('form.endsBeforeStart'),
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { teamId: '', site: ALL_SITES, validFrom: defaultFrom, validTo: undefined },
  });
  const { errors } = form.formState;
  const teamId = useWatch({ control: form.control, name: 'teamId' });
  const team = teams.data?.items.find((item) => item.id === teamId);
  const onProject = new Set(assigned.map((assignment) => assignment.team.id));

  const submit = form.handleSubmit((values) => {
    setError(undefined);
    assign.mutate(
      {
        teamId: values.teamId,
        jobSiteId: values.site === ALL_SITES ? undefined : values.site,
        validFrom: values.validFrom,
        validTo: values.validTo,
      },
      {
        onSuccess: (created) => {
          notify.success(t('toast.teamAssigned', { team: created.team.name, count: created.memberCount }));
          onClose();
        },
        onError: (failure) => {
          if (failure instanceof ApiError && failure.isConflict) {
            form.setError('validFrom', { type: 'server', message: t('assign.overlap') });
          } else {
            setError(failure);
          }
        },
      },
    );
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      busy={assign.isPending}
      title={t('assign.title')}
      subtitle={project.name}
      footer={
        <>
          <Button onClick={onClose} disabled={assign.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" form={ASSIGN_FORM} variant="primary" loading={assign.isPending}>
            {t('assign.confirm')}
          </Button>
        </>
      }
    >
      <form
        id={ASSIGN_FORM}
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex flex-col gap-16"
      >
        {error ? (
          <Banner tone="danger" title={t('assign.failed')}>
            {errorMessage(error)}
          </Banner>
        ) : null}
        {teams.isError ? (
          <Banner tone="danger" title={t('assign.teamsFailed')}>
            {errorMessage(teams.error)}
          </Banner>
        ) : null}
        <Controller
          control={form.control}
          name="teamId"
          render={({ field }) => (
            <Field
              label={t('assign.team')}
              required
              error={errors.teamId?.message}
              hint={team ? t('assign.members', { count: team.memberCount }) : t('assign.teamHint')}
            >
              <Select
                value={field.value || undefined}
                onValueChange={field.onChange}
                placeholder={teams.isPending ? t('assign.loadingTeams') : t('assign.pickTeam')}
                disabled={teams.isPending || assign.isPending}
                options={(teams.data?.items ?? []).map((item) => ({
                  value: item.id,
                  label: onProject.has(item.id) ? t('assign.alreadyOn', { team: item.name }) : item.name,
                }))}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="site"
          render={({ field }) => (
            <Field label={t('assign.site')} hint={t('assign.siteHint')}>
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={assign.isPending}
                options={[
                  { value: ALL_SITES, label: t('assign.allSites') },
                  ...sites
                    .filter((site) => site.active)
                    .map((site) => ({ value: site.id, label: site.name })),
                ]}
              />
            </Field>
          )}
        />
        <div className="grid gap-16 tablet:grid-cols-2">
          <Controller
            control={form.control}
            name="validFrom"
            render={({ field }) => (
              <OptionalDate
                label={t('assign.from')}
                optional={false}
                value={field.value || undefined}
                onChange={(next) => field.onChange(next ?? '')}
                error={errors.validFrom?.message}
                disabled={assign.isPending}
              />
            )}
          />
          <Controller
            control={form.control}
            name="validTo"
            render={({ field }) => (
              <OptionalDate
                label={t('assign.to')}
                value={field.value}
                onChange={field.onChange}
                error={errors.validTo?.message}
                hint={t('assign.toHint')}
                disabled={assign.isPending}
              />
            )}
          />
        </div>
      </form>
    </Dialog>
  );
}

export function RemoveTeamDialog({
  projectId,
  assignment,
  onClose,
}: {
  projectId: string;
  assignment: TeamAssignment;
  onClose: () => void;
}) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const remove = useRemoveTeam(projectId);
  const [error, setError] = useState<unknown>();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      tone="danger"
      title={t('removeTeam.title', { team: assignment.team.name })}
      subtitle={assignment.jobSite?.name ?? t('assign.allSites')}
      confirmLabel={t('removeTeam.confirm')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() => {
        setError(undefined);
        remove.mutate(assignment.id, {
          onSuccess: () => {
            notify.success(t('toast.teamRemoved', { team: assignment.team.name }));
            onClose();
          },
          onError: setError,
        });
      }}
    >
      <div className="flex flex-col gap-12">
        {error ? (
          <Banner tone="danger" title={t('removeTeam.failed')}>
            {errorMessage(error)}
          </Banner>
        ) : null}
        <p className="fga-body-default text-text-primary">{t('removeTeam.body')}</p>
      </div>
    </ConfirmDialog>
  );
}

/** Take a job site out of the app's site list, or back in. */
export function SiteActiveDialog({
  projectId,
  site,
  onClose,
}: {
  projectId: string;
  site: JobSite;
  onClose: () => void;
}) {
  const t = useTranslations('projects');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const save = useSaveJobSite(projectId);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<unknown>();
  const next = !site.active;
  return (
    <>
      <ConfirmDialog
        open={!conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={
          next
            ? t('siteActive.activateTitle', { name: site.name })
            : t('siteActive.deactivateTitle', { name: site.name })
        }
        confirmLabel={next ? t('siteActive.activate') : t('siteActive.deactivate')}
        pending={save.isPending}
        onConfirm={() => {
          setError(undefined);
          save.mutate(
            { kind: 'update', jobSiteId: site.id, body: siteUpdateOf(site, { active: next }) },
            {
              onSuccess: (saved) => {
                notify.success(
                  saved.active
                    ? t('toast.siteActivated', { name: saved.name })
                    : t('toast.siteDeactivated', { name: saved.name }),
                );
                onClose();
              },
              onError: (failure) => {
                if (isVersionConflict(failure)) setConflict(true);
                else setError(failure);
              },
            },
          );
        }}
      >
        <div className="flex flex-col gap-12">
          {error ? (
            <Banner tone="danger" title={t('siteActive.failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
          <p className="fga-body-default text-text-primary">
            {next ? t('siteActive.activateBody') : t('siteActive.deactivateBody')}
          </p>
        </div>
      </ConfirmDialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onReload={() => {
          void queryClient.invalidateQueries({ queryKey: projectKeys.all });
          onClose();
        }}
        title={t('conflict.siteTitle')}
        description={t('conflict.body')}
      />
    </>
  );
}
