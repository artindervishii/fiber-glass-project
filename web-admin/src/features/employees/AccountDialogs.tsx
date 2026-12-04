'use client';

import { Copy, KeyRound, ShieldOff, UserCheck, UserX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import {
  type Employee,
  useActivateEmployee,
  useDeactivateEmployee,
  useEmployee,
  useResetPassword,
  useResetTwoStep,
  useUpdateEmployee,
} from './api';
import { updateBody } from './employeeForm';
import { useDayFormat } from '../working-hours/format';

/** "FG-2041 · Crew 4 · since 14 Mar 2022" */
function useEmployeeLine() {
  const t = useTranslations('employees');
  const day = useDayFormat();
  return (employee: Employee) =>
    [
      employee.employeeNumber,
      employee.team?.name,
      employee.hiredOn ? t('deactivate.since', { date: day.medium(employee.hiredOn) }) : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
}

/**
 * Deactivate an employee (04 Employees · Deactivate dialog): the account is disabled and every session ends.
 * The optional last working day is saved on the record first. The drawn reason, note and "notify supervisor"
 * fields have no place in the backend and are left out.
 */
export function DeactivateDialog({
  employeeId,
  open,
  onOpenChange,
  onDone,
}: {
  employeeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: (employee: Employee) => void;
}) {
  const t = useTranslations('employees.deactivate');
  const errorMessage = useErrorMessage();
  const line = useEmployeeLine();
  const employee = useEmployee(employeeId);
  const update = useUpdateEmployee(employeeId);
  const deactivate = useDeactivateEmployee();
  const [lastDay, setLastDay] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [conflict, setConflict] = useState(false);
  const pending = update.isPending || deactivate.isPending;
  const record = employee.data;

  async function confirm() {
    if (!record) return;
    setError(undefined);
    try {
      if (lastDay && lastDay !== record.leftOn) {
        await update.mutateAsync(updateBody(record, { leftOn: lastDay }));
      }
      const done = await deactivate.mutateAsync(record.id);
      notify.success(t('done', { name: done.displayName }));
      onOpenChange(false);
      setLastDay(undefined);
      onDone?.(done);
    } catch (failure) {
      if (failure instanceof ApiError && failure.isConflict) setConflict(true);
      else setError(failure);
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            setError(undefined);
            setLastDay(undefined);
          }
          onOpenChange(next);
        }}
        tone="danger"
        icon={<UserX strokeWidth={1.75} />}
        title={record ? t('title', { name: record.displayName }) : t('titleGeneric')}
        subtitle={record ? line(record) : undefined}
        confirmLabel={t('confirm')}
        confirmVariant="danger"
        onConfirm={() => void confirm()}
        pending={pending || employee.isPending}
      >
        <div className="flex flex-col gap-16">
          <ul className="flex list-disc flex-col gap-4 pl-16">
            <li>{t('signIn')}</li>
            <li>{t('kept')}</li>
            <li>{t('reversible')}</li>
          </ul>
          {record ? (
            <Field label={t('lastDay')} optional hint={t('lastDayHint')}>
              <DatePicker
                value={lastDay ?? record.leftOn}
                onValueChange={setLastDay}
                isDisabled={(day) => (record.hiredOn ? day < record.hiredOn : false)}
              />
            </Field>
          ) : null}
          {employee.isError ? (
            <Banner tone="danger" title={t('loadFailed')}>
              {errorMessage(employee.error)}
            </Banner>
          ) : null}
          {error ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(error)}
            </Banner>
          ) : null}
        </div>
      </ConfirmDialog>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        reloading={employee.isFetching}
        onReload={() => void employee.refetch().then(() => setConflict(false))}
      />
    </>
  );
}

export function ActivateDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.activate');
  const errorMessage = useErrorMessage();
  const activate = useActivateEmployee();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) activate.reset();
        onOpenChange(next);
      }}
      tone="success"
      icon={<UserCheck strokeWidth={1.75} />}
      title={t('title', { name: employee.displayName })}
      confirmLabel={t('confirm')}
      pending={activate.isPending}
      onConfirm={() =>
        activate.mutate(employee.id, {
          onSuccess: (done) => {
            notify.success(t('done', { name: done.displayName }));
            onOpenChange(false);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('body')}</p>
        {activate.isError ? (
          <Banner tone="danger" title={t('failed')}>
            {errorMessage(activate.error)}
          </Banner>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

/**
 * A one-time password, shown once: the page keeps it only while this is on screen and never stores it. The
 * employee chooses their own password at the next sign-in.
 */
export function OneTimePassword({ password, hint }: { password: string; hint?: string }) {
  const t = useTranslations('employees.oneTimePassword');
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-8 rounded-control border border-admin-border-default bg-admin-surface-subtle px-12 py-8">
        <code
          aria-label={t('label')}
          className="min-w-0 flex-1 fga-body-strong font-mono tracking-wide break-all text-text-primary"
        >
          {password}
        </code>
        <Button
          size="small"
          icon={<Copy strokeWidth={1.75} />}
          onClick={() =>
            navigator.clipboard.writeText(password).then(
              () => setCopied(true),
              () => notify.error(t('copyFailed')),
            )
          }
        >
          {copied ? t('copied') : t('copy')}
        </Button>
      </div>
      <p className="fga-caption text-admin-text-tertiary">{hint ?? t('hint')}</p>
    </div>
  );
}

/** Reset password: confirm, then show the one-time password once. Every session of the employee ends. */
export function ResetPasswordDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.resetPassword');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const reset = useResetPassword();
  const password = reset.data?.oneTimePassword;

  function close() {
    reset.reset();
    onOpenChange(false);
  }

  if (password) {
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        tone="success"
        icon={<KeyRound strokeWidth={1.75} />}
        title={t('doneTitle')}
        subtitle={employee.displayName}
        footer={
          <Button variant="primary" onClick={close}>
            {tCommon('close')}
          </Button>
        }
      >
        <OneTimePassword password={password} />
      </Dialog>
    );
  }
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      tone="warning"
      icon={<KeyRound strokeWidth={1.75} />}
      title={t('title', { name: employee.displayName })}
      confirmLabel={t('confirm')}
      pending={reset.isPending}
      onConfirm={() => reset.mutate(employee.id)}
    >
      <div className="flex flex-col gap-12">
        <p>{t('body')}</p>
        {reset.isError ? (
          <Banner tone="danger" title={t('failed')}>
            {errorMessage(reset.error)}
          </Banner>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

export function ResetTwoStepDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.resetTwoStep');
  const errorMessage = useErrorMessage();
  const reset = useResetTwoStep();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset.reset();
        onOpenChange(next);
      }}
      tone="warning"
      icon={<ShieldOff strokeWidth={1.75} />}
      title={t('title', { name: employee.displayName })}
      confirmLabel={t('confirm')}
      confirmVariant="danger"
      pending={reset.isPending}
      onConfirm={() =>
        reset.mutate(employee.id, {
          onSuccess: () => {
            notify.success(t('done'));
            onOpenChange(false);
          },
        })
      }
    >
      <div className="flex flex-col gap-12">
        <p>{t('body')}</p>
        {reset.isError ? (
          <Banner tone="danger" title={t('failed')}>
            {errorMessage(reset.error)}
          </Banner>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
