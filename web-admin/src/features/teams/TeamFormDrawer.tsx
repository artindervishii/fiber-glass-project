'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Switch } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select } from '@/components/form/Select';
import { Textarea } from '@/components/form/Textarea';
import { Drawer } from '@/components/overlay/Drawer';
import { ApiError, type FieldErrorCode } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { type EmployeeSummary, employeeKeys, useEmployees } from '../employees/api';
import { addMember, addSupervisor, type Team, teamKeys, useCreateTeam, useUpdateTeam } from './api';
import { EmployeePicker } from './EmployeePicker';

const NONE = '__none';

const teamSchema = z.object({
  name: z.string().trim().min(1, 'REQUIRED').max(100, 'TOO_LONG'),
  description: z.string().trim().max(500, 'TOO_LONG'),
  active: z.boolean(),
});
type TeamFormValues = z.infer<typeof teamSchema>;
const TEAM_FIELDS = ['name', 'description', 'active'] as const;

/**
 * Create team (05) and Edit team, one drawer. Creating also sets a supervisor and the first members (each joins
 * by its own request; a member leaves their current team). Editing changes name, description and whether the
 * team is active; members and supervisors are changed with Assign employees.
 *
 * Mount it with a new `key` for each opening, so the form starts from the team as last loaded.
 */
export function TeamFormDrawer({
  team,
  open,
  onOpenChange,
  onSaved,
}: {
  team?: Team;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (team: Team) => void;
}) {
  const t = useTranslations('teams.form');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const queryClient = useQueryClient();
  const formId = useId();
  const create = useCreateTeam();
  const update = useUpdateTeam(team?.id ?? '');
  const people = useEmployees(
    { page: 0, size: 100, sort: { field: 'lastName', direction: 'asc' }, active: true },
    open && !team,
  );
  const [supervisorId, setSupervisorId] = useState(NONE);
  const [members, setMembers] = useState<EmployeeSummary[]>([]);
  const [failure, setFailure] = useState<unknown>();
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<TeamFormValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: {
      name: team?.name ?? '',
      description: team?.description ?? '',
      active: team?.active ?? true,
    },
    mode: 'onTouched',
  });
  const { register, control, handleSubmit, setError, formState } = form;
  const message = (field: keyof TeamFormValues) => {
    const error = formState.errors[field];
    if (!error) return undefined;
    if (error.type === 'server') return error.message;
    return fieldMessage((error.message as FieldErrorCode | undefined) ?? undefined);
  };
  const selected = new Set(members.map((m) => m.id));
  const moving = members.filter((m) => m.team).length;

  const submit = handleSubmit(async (values) => {
    setFailure(undefined);
    setSaving(true);
    try {
      if (team) {
        const saved = await update.mutateAsync({
          name: values.name,
          ...(values.description ? { description: values.description } : {}),
          active: values.active,
          version: team.version,
        });
        notify.success(t('saved', { name: saved.name }));
        onSaved?.(saved);
        onOpenChange(false);
        return;
      }
      const created = await create.mutateAsync({
        name: values.name,
        ...(values.description ? { description: values.description } : {}),
      });
      // One request per person; a failure does not undo the team, it is reported instead.
      let failed = 0;
      for (const member of members) {
        try {
          await addMember(created.id, member.id);
        } catch {
          failed += 1;
        }
      }
      if (supervisorId !== NONE) {
        try {
          await addSupervisor(created.id, supervisorId);
        } catch {
          failed += 1;
        }
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: teamKeys.all }),
        queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
      ]);
      if (failed > 0) notify.error(t('partlyCreated', { name: created.name, count: failed }));
      else notify.success(t('created', { name: created.name }));
      onSaved?.(created);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.isConflict &&
        error.fieldErrors.some((f) => f.field === 'name')
      ) {
        setError('name', { type: 'server', message: t('nameTaken') });
      } else if (error instanceof ApiError && error.isConflict && error.fieldErrors.length === 0 && team) {
        setStale(true);
      } else if (!applyFieldErrors(error, setError, (code) => fieldMessage(code), TEAM_FIELDS))
        setFailure(error);
    } finally {
      setSaving(false);
    }
  });

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        widthClassName="w-drawer-wide"
        title={team ? t('editTitle') : t('createTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" form={formId} variant="primary" loading={saving}>
              {team ? t('save') : t('create')}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-field-gap">
          {failure ? (
            <Banner tone="danger" title={team ? t('saveFailed') : t('createFailed')}>
              {errorMessage(failure)}
            </Banner>
          ) : null}
          <Field label={t('name')} required error={message('name')}>
            <Input autoComplete="off" placeholder={t('namePlaceholder')} {...register('name')} />
          </Field>
          <Field label={t('description')} optional hint={t('descriptionHint')} error={message('description')}>
            <Textarea rows={2} {...register('description')} />
          </Field>
          {team ? (
            <Controller
              control={control}
              name="active"
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  label={field.value ? t('active') : t('inactive')}
                />
              )}
            />
          ) : (
            <>
              <Field label={t('supervisor')} optional hint={t('supervisorHint')}>
                <Select
                  value={supervisorId}
                  onValueChange={setSupervisorId}
                  options={[
                    { value: NONE, label: t('noSupervisor') },
                    ...(people.data?.items ?? []).map((person) => ({
                      value: person.id,
                      label: person.displayName,
                    })),
                  ]}
                />
              </Field>
              <div className="flex flex-col gap-8">
                <p className="fg-label-caption text-text-primary">{t('members')}</p>
                {members.length > 0 ? (
                  <ul className="flex flex-wrap gap-8" aria-label={t('chosen')}>
                    {members.map((member) => (
                      <li
                        key={member.id}
                        className="flex items-center gap-4 rounded-control border border-admin-border-default py-2 pr-2 pl-8 fga-label text-text-primary"
                      >
                        {member.displayName}
                        <button
                          type="button"
                          aria-label={t('remove', { name: member.displayName })}
                          onClick={() => setMembers((current) => current.filter((m) => m.id !== member.id))}
                          className="flex size-20 items-center justify-center rounded-cell text-admin-text-tertiary outline-none hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring"
                        >
                          <X className="size-12" strokeWidth={2} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <EmployeePicker
                  className="h-(--container-filter-popover)"
                  selected={selected}
                  onToggle={(employee, checked) =>
                    setMembers((current) =>
                      checked ? [...current, employee] : current.filter((m) => m.id !== employee.id),
                    )
                  }
                />
              </div>
              {moving > 0 ? (
                <Banner tone="info" title={t('movingTitle')}>
                  {t('movingBody', { count: moving })}
                </Banner>
              ) : null}
            </>
          )}
        </form>
      </Drawer>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
          if (team) void queryClient.invalidateQueries({ queryKey: teamKeys.detail(team.id) });
        }}
      />
    </>
  );
}
