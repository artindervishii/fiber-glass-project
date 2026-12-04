'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UsersRound, UserX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Select } from '@/components/form/Select';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { api, unwrap } from '@/lib/api/client';
import { useErrorMessage } from '@/lib/api/messages';
import { addMember, type TeamSummary, teamKeys } from '../teams/api';
import { employeeKeys, type EmployeeSummary } from './api';

interface BulkResult {
  done: number;
  failed: { employee: EmployeeSummary; error: unknown }[];
}

/** Runs one request per employee (the backend has no bulk call) and keeps going past failures. */
async function eachEmployee(
  employees: readonly EmployeeSummary[],
  run: (employee: EmployeeSummary) => Promise<unknown>,
): Promise<BulkResult> {
  const result: BulkResult = { done: 0, failed: [] };
  for (const employee of employees) {
    try {
      await run(employee);
      result.done += 1;
    } catch (error) {
      result.failed.push({ employee, error });
    }
  }
  return result;
}

function useBulk(run: (employee: EmployeeSummary) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (employees: readonly EmployeeSummary[]) => eachEmployee(employees, run),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
        queryClient.invalidateQueries({ queryKey: teamKeys.all }),
      ]),
  });
}

function FailedList({ result }: { result: BulkResult }) {
  const t = useTranslations('employees.bulk');
  const errorMessage = useErrorMessage();
  if (result.failed.length === 0) return null;
  return (
    <Banner tone="danger" title={t('someFailed', { failed: result.failed.length, done: result.done })}>
      <ul className="mt-4 flex flex-col gap-2">
        {result.failed.map(({ employee, error }) => (
          <li key={employee.id}>
            {employee.displayName}: {errorMessage(error)}
          </li>
        ))}
      </ul>
    </Banner>
  );
}

export function BulkAssignTeamDialog({
  open,
  onOpenChange,
  employees,
  teams,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: readonly EmployeeSummary[];
  teams: readonly TeamSummary[];
  onDone: () => void;
}) {
  const t = useTranslations('employees.bulk');
  const [teamId, setTeamId] = useState<string>();
  const assign = useBulk((employee) => addMember(teamId ?? '', employee.id));
  const team = teams.find((option) => option.id === teamId);
  const moving = employees.filter((employee) => employee.team && employee.team.id !== teamId).length;

  function close(next: boolean) {
    if (!next) {
      assign.reset();
      setTeamId(undefined);
    }
    onOpenChange(next);
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={close}
      icon={<UsersRound strokeWidth={1.75} />}
      title={t('assignTitle', { count: employees.length })}
      confirmLabel={t('assignConfirm')}
      pending={assign.isPending}
      onConfirm={() => {
        if (!teamId) return;
        // After a partial failure, a second try sends only the ones that failed.
        const pending = assign.data ? assign.data.failed.map((f) => f.employee) : employees;
        assign.mutate(pending, {
          onSuccess: (result) => {
            if (result.failed.length > 0) return;
            notify.success(t('assigned', { count: result.done, team: team?.name ?? '' }));
            onDone();
            close(false);
          },
        });
      }}
    >
      <div className="flex flex-col gap-16">
        <Field label={t('team')} required>
          <Select
            value={teamId}
            onValueChange={setTeamId}
            placeholder={t('chooseTeam')}
            options={teams.map((option) => ({ value: option.id, label: option.name }))}
          />
        </Field>
        {moving > 0 ? <p>{t('moving', { count: moving })}</p> : null}
        {assign.data ? <FailedList result={assign.data} /> : null}
      </div>
    </ConfirmDialog>
  );
}

export function BulkDeactivateDialog({
  open,
  onOpenChange,
  employees,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: readonly EmployeeSummary[];
  onDone: () => void;
}) {
  const t = useTranslations('employees.bulk');
  const tDeactivate = useTranslations('employees.deactivate');
  const deactivate = useBulk((employee) =>
    unwrap(
      api.POST('/api/v1/employees/{employeeId}/deactivate', {
        params: { path: { employeeId: employee.id } },
      }),
    ),
  );

  function close(next: boolean) {
    if (!next) deactivate.reset();
    onOpenChange(next);
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={close}
      tone="danger"
      icon={<UserX strokeWidth={1.75} />}
      title={t('deactivateTitle', { count: employees.length })}
      confirmLabel={t('deactivateConfirm', { count: employees.length })}
      confirmVariant="danger"
      pending={deactivate.isPending}
      onConfirm={() =>
        deactivate.mutate(deactivate.data ? deactivate.data.failed.map((f) => f.employee) : employees, {
          onSuccess: (result) => {
            if (result.failed.length > 0) return;
            notify.success(t('deactivated', { count: result.done }));
            onDone();
            close(false);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p className="fga-body-strong text-text-primary">
          {employees
            .slice(0, 5)
            .map((employee) => employee.displayName)
            .join(', ')}
          {employees.length > 5 ? ` ${t('andMore', { count: employees.length - 5 })}` : ''}
        </p>
        <ul className="flex list-disc flex-col gap-4 pl-16">
          <li>{tDeactivate('signIn')}</li>
          <li>{tDeactivate('kept')}</li>
          <li>{tDeactivate('reversible')}</li>
        </ul>
        {deactivate.data ? <FailedList result={deactivate.data} /> : null}
      </div>
    </ConfirmDialog>
  );
}
