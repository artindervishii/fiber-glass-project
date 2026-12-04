'use client';

import { Undo2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Avatar } from '@/components/data/Avatar';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Select } from '@/components/form/Select';
import { Dialog } from '@/components/overlay/Dialog';
import { cn } from '@/lib/cn';
import { useEmployees } from '../employees/api';
import { type EmployeeRef, type Team, useChangeMembership } from './api';
import { EmployeePicker } from './EmployeePicker';

interface Person {
  id: string;
  displayName: string;
  /** Job title or employee number, whichever the source has. */
  detail?: string;
}

const NONE = '__none';

/**
 * Assign employees (05): tick people on the left to add them, remove members on the right, and change who
 * supervises the team. Nothing is sent until Save; each change is then one request, and any that fail are
 * reported while the others stay.
 *
 * Mount it only while open, so every opening starts from the team as last loaded.
 */
export function AssignEmployeesDialog({
  team,
  open,
  onOpenChange,
}: {
  team: Team;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('teams.assign');
  const change = useChangeMembership(team.id);
  const people = useEmployees({
    page: 0,
    size: 100,
    sort: { field: 'lastName', direction: 'asc' },
    active: true,
  });
  const [added, setAdded] = useState<Map<string, Person>>(() => new Map());
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [supervisorsAdded, setSupervisorsAdded] = useState<Map<string, Person>>(() => new Map());
  const [supervisorsRemoved, setSupervisorsRemoved] = useState<Set<string>>(() => new Set());
  const [supervisorChoice, setSupervisorChoice] = useState(NONE);

  const memberIds = useMemo(() => new Set(team.members.map((m) => m.id)), [team.members]);
  const supervisorIds = useMemo(() => new Set(team.supervisors.map((s) => s.id)), [team.supervisors]);
  const selected = new Set([
    ...team.members.filter((m) => !removed.has(m.id)).map((m) => m.id),
    ...added.keys(),
  ]);
  const supervisors: (Person & { pending: boolean })[] = [
    ...team.supervisors
      .filter((s) => !supervisorsRemoved.has(s.id))
      .map((s) => ({ ...fromRef(s), pending: false })),
    ...[...supervisorsAdded.values()].map((p) => ({ ...p, pending: true })),
  ];
  const supervisorOptions = (people.data?.items ?? []).filter((p) => !supervisors.some((s) => s.id === p.id));
  const changes = added.size + removed.size + supervisorsAdded.size + supervisorsRemoved.size;

  const toggleMember = (person: Person, checked: boolean) => {
    if (memberIds.has(person.id)) {
      setRemoved((current) => toggled(current, person.id, !checked));
    } else {
      setAdded((current) => {
        const next = new Map(current);
        if (checked) next.set(person.id, person);
        else next.delete(person.id);
        return next;
      });
    }
  };

  const removeSupervisor = (id: string) => {
    if (supervisorIds.has(id)) setSupervisorsRemoved((current) => toggled(current, id, true));
    else
      setSupervisorsAdded((current) => {
        const next = new Map(current);
        next.delete(id);
        return next;
      });
  };

  const addSupervisor = (id: string) => {
    setSupervisorChoice(NONE);
    if (supervisorsRemoved.has(id)) {
      setSupervisorsRemoved((current) => toggled(current, id, false));
      return;
    }
    const person = people.data?.items.find((p) => p.id === id);
    if (!person) return;
    setSupervisorsAdded((current) =>
      new Map(current).set(id, { id, displayName: person.displayName, detail: person.jobTitle }),
    );
  };

  const save = async () => {
    const result = await change.mutateAsync({
      addMembers: [...added.keys()],
      removeMembers: [...removed],
      addSupervisors: [...supervisorsAdded.keys()],
      removeSupervisors: [...supervisorsRemoved],
    });
    if (result.failed.length > 0) {
      notify.error(t('partlySaved', { count: result.failed.length }));
    } else {
      notify.success(t('saved', { team: team.name }));
    }
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      busy={change.isPending}
      title={t('title', { team: team.name })}
      subtitle={t('subtitle')}
      footer={
        <>
          <p className="mr-auto fga-body-default text-admin-text-tertiary" aria-live="polite">
            {t('changes', { added: added.size, removed: removed.size })}
            {supervisorsAdded.size + supervisorsRemoved.size > 0
              ? ` · ${t('supervisorChanges', { count: supervisorsAdded.size + supervisorsRemoved.size })}`
              : ''}
          </p>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={change.isPending}>
            {t('cancel')}
          </Button>
          <Button
            variant="primary"
            onClick={() => void save()}
            loading={change.isPending}
            disabled={changes === 0}
          >
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-16">
        <div className="grid gap-16 tablet:grid-cols-2">
          <EmployeePicker
            className="h-(--container-filter-popover)"
            teamId={team.id}
            selected={selected}
            onToggle={(employee, checked) =>
              toggleMember(
                { id: employee.id, displayName: employee.displayName, detail: employee.jobTitle },
                checked,
              )
            }
          />
          <section
            aria-labelledby="assign-members"
            className="flex h-(--container-filter-popover) min-h-0 flex-col overflow-hidden rounded-card border border-admin-border-default"
          >
            <header className="flex items-center gap-8 border-b border-admin-border-default px-16 py-12">
              <h3 id="assign-members" className="fga-heading-card text-text-primary">
                {t('members')}
              </h3>
              <span className="ml-auto fga-caption text-admin-text-tertiary tabular-nums">
                {t('memberCount', { count: selected.size, added: added.size })}
              </span>
            </header>
            <ul className="min-h-0 flex-1 divide-y divide-admin-border-default overflow-y-auto">
              {[...added.values()].map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  badge={t('new')}
                  action={
                    <IconButton
                      size="small"
                      label={t('removeNew', { name: person.displayName })}
                      icon={<X strokeWidth={1.75} />}
                      onClick={() => toggleMember(person, false)}
                    />
                  }
                />
              ))}
              {team.members.map((member) => {
                const person = fromRef(member);
                const leaving = removed.has(member.id);
                return (
                  <PersonRow
                    key={member.id}
                    person={person}
                    struck={leaving}
                    badge={leaving ? t('leaving') : undefined}
                    action={
                      leaving ? (
                        <IconButton
                          size="small"
                          label={t('keep', { name: member.displayName })}
                          icon={<Undo2 strokeWidth={1.75} />}
                          onClick={() => toggleMember(person, true)}
                        />
                      ) : (
                        <IconButton
                          size="small"
                          label={t('remove', { name: member.displayName })}
                          icon={<X strokeWidth={1.75} />}
                          onClick={() => toggleMember(person, false)}
                        />
                      )
                    }
                  />
                );
              })}
              {team.members.length === 0 && added.size === 0 ? (
                <li className="px-16 py-20 fga-body-default text-admin-text-tertiary">{t('noMembers')}</li>
              ) : null}
            </ul>
          </section>
        </div>
        <section aria-labelledby="assign-supervisors" className="flex flex-col gap-8">
          <h3 id="assign-supervisors" className="fga-heading-card text-text-primary">
            {t('supervisors')}
          </h3>
          <p className="fga-caption text-admin-text-tertiary">{t('supervisorsHint')}</p>
          {supervisors.length > 0 ? (
            <ul className="flex flex-wrap gap-8" aria-label={t('supervisors')}>
              {supervisors.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center gap-8 rounded-control border border-admin-border-default py-2 pr-2 pl-4 fga-label text-text-primary"
                >
                  <Avatar name={person.displayName} size="small" />
                  {person.displayName}
                  {person.pending ? <span className="text-admin-text-tertiary">{t('new')}</span> : null}
                  <IconButton
                    size="small"
                    label={t('removeSupervisor', { name: person.displayName })}
                    icon={<X strokeWidth={1.75} />}
                    onClick={() => removeSupervisor(person.id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="fga-body-default text-admin-text-tertiary">{t('noSupervisor')}</p>
          )}
          <Field label={t('addSupervisor')} className="tablet:max-w-search-field">
            <Select
              value={supervisorChoice}
              onValueChange={(value) => (value === NONE ? undefined : addSupervisor(value))}
              placeholder={t('chooseSupervisor')}
              options={[
                { value: NONE, label: t('chooseSupervisor') },
                ...supervisorOptions.map((p) => ({ value: p.id, label: p.displayName })),
              ]}
            />
          </Field>
        </section>
        {added.size > 0 ? (
          <Banner tone="info" title={t('whatChanges')}>
            {t('whatChangesBody', { count: added.size, team: team.name })}
          </Banner>
        ) : null}
      </div>
    </Dialog>
  );
}

function PersonRow({
  person,
  badge,
  struck = false,
  action,
}: {
  person: Person;
  badge?: string;
  struck?: boolean;
  action: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-12 px-16 py-8">
      <Avatar name={person.displayName} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate fga-body-strong text-text-primary',
            struck && 'text-admin-text-tertiary line-through',
          )}
        >
          {person.displayName}
        </p>
        {person.detail ? (
          <p className="truncate fga-caption text-admin-text-tertiary">{person.detail}</p>
        ) : null}
      </div>
      {badge ? <span className="fga-caption text-admin-text-tertiary">{badge}</span> : null}
      {action}
    </li>
  );
}

function fromRef(ref: EmployeeRef): Person {
  return { id: ref.id, displayName: ref.displayName, detail: ref.employeeNumber };
}

function toggled(set: ReadonlySet<string>, id: string, present: boolean): Set<string> {
  const next = new Set(set);
  if (present) next.add(id);
  else next.delete(id);
  return next;
}
