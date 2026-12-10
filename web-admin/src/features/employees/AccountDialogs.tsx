'use client';

import { KeyRound, Link2, ShieldOff, UserCheck, UserX } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { DatePicker } from '@/components/date/DatePicker';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import {
  newPasswordSchema,
  policyLimits,
  usePasswordPolicy,
  usePasswordText,
} from '@/features/auth/passwordPolicy';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { type PasswordMode, ShownOnce, TemporaryPasswordChoice } from './AccountSetup';
import {
  type Employee,
  type SetupState,
  useActivateEmployee,
  useDeactivateEmployee,
  useEmployee,
  useResetPassword,
  useResetTwoStep,
  useSendInvitation,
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
  setupState,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName'>;
  /** The account's setup state when known: only someone who chose a password signs in with it again. */
  setupState?: SetupState;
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
        <p>{setupState === undefined || setupState === 'ACTIVE' ? t('body') : t('bodyNotSetUp')}</p>
        {activate.isError ? (
          <Banner tone="danger" title={t('failed')}>
            {errorMessage(activate.error)}
          </Banner>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

/** Expiry of a temporary password or link: "Mon, 10 Dec 2026, 09:00". */
function useExpiryTime() {
  const format = useFormatter();
  return (instant: string) =>
    format.dateTime(new Date(instant), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
}

/**
 * A generated temporary password, shown once: the page keeps it only while this is on screen and never stores
 * it. The employee chooses their own password at the next sign-in.
 */
export function OneTimePassword({ password, hint }: { password: string; hint?: string }) {
  const t = useTranslations('employees.oneTimePassword');
  return <ShownOnce value={password} label={t('label')} hint={hint ?? t('hint')} />;
}

type PasswordResult = { generated?: string; expiresAt: string };

/**
 * A new temporary password (04 · not drawn; built from the confirm dialog): generated, or set by the administrator
 * with the company's rules as the hint. A generated one is shown once with its expiry; every session of the
 * employee ends and open activation links stop working.
 */
export function ResetPasswordDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName' | 'account'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.resetPassword');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const expiry = useExpiryTime();
  const reset = useResetPassword();
  const policy = usePasswordPolicy(open);
  const password = usePasswordText(policyLimits(policy.data));
  const [mode, setMode] = useState<PasswordMode>('GENERATE');
  const [chosen, setChosen] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<unknown>();
  const [result, setResult] = useState<PasswordResult>();
  const ownPassword = employee.account?.setupState === 'ACTIVE';

  function close() {
    reset.reset();
    setResult(undefined);
    setChosen('');
    setMode('GENERATE');
    setFieldError(undefined);
    setFailure(undefined);
    onOpenChange(false);
  }

  function confirm() {
    setFailure(undefined);
    setFieldError(undefined);
    const manual = mode === 'MANUAL';
    if (manual) {
      const check = newPasswordSchema(policyLimits(policy.data), password.schemaMessages).safeParse(chosen);
      if (!check.success) {
        setFieldError(check.error.issues[0]?.message);
        return;
      }
    }
    reset.mutate(
      { employeeId: employee.id, temporaryPassword: manual ? chosen : undefined },
      {
        onSuccess: (answer) => {
          setResult({ generated: answer.oneTimePassword, expiresAt: answer.expiresAt });
          setChosen('');
          // The answer holds the password: drop it from the mutation cache, keep it only on screen.
          reset.reset();
        },
        onError: (error) => {
          const passwordError =
            error instanceof ApiError
              ? error.fieldErrors.find((f) => f.field === 'temporaryPassword')
              : undefined;
          if (passwordError) setFieldError(password.forCode(passwordError.code));
          else setFailure(error);
        },
      },
    );
  }

  if (result) {
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        tone="success"
        icon={<KeyRound strokeWidth={1.75} />}
        title={result.generated ? t('doneTitle') : t('doneManualTitle')}
        subtitle={employee.displayName}
        footer={
          <Button variant="primary" onClick={close}>
            {tCommon('close')}
          </Button>
        }
      >
        <div className="flex flex-col gap-12">
          {result.generated ? <OneTimePassword password={result.generated} hint={t('doneHint')} /> : null}
          <p>
            {result.generated
              ? t('validUntil', { time: expiry(result.expiresAt) })
              : t('doneManualBody', { time: expiry(result.expiresAt) })}
          </p>
        </div>
      </Dialog>
    );
  }
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      tone="warning"
      icon={<KeyRound strokeWidth={1.75} />}
      title={
        ownPassword
          ? t('title', { name: employee.displayName })
          : t('titleTemporary', { name: employee.displayName })
      }
      confirmLabel={mode === 'MANUAL' ? t('confirmManual') : t('confirm')}
      pending={reset.isPending}
      onConfirm={confirm}
    >
      <div className="flex flex-col gap-16">
        <p>{ownPassword ? t('body') : t('bodyTemporary')}</p>
        <TemporaryPasswordChoice
          mode={mode}
          onModeChange={(next) => {
            setMode(next);
            setFieldError(undefined);
          }}
          password={chosen}
          onPasswordChange={(value) => {
            setChosen(value);
            setFieldError(undefined);
          }}
          hint={password.hint}
          error={fieldError}
          disabled={reset.isPending}
        />
        {failure ? (
          <Banner tone="danger" title={t('failed')}>
            {failure instanceof ApiError && failure.code === 'RATE_LIMITED'
              ? t('rateLimited')
              : errorMessage(failure)}
          </Banner>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

/**
 * Copy an activation link (04 · Invitation sent shows the action; the dialog is not drawn): a new link that is
 * not emailed but shown once, for the administrator to pass on. Any earlier link and an unused temporary password
 * stop working.
 */
export function ActivationLinkDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Pick<Employee, 'id' | 'displayName' | 'account'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.activationLink');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const expiry = useExpiryTime();
  const send = useSendInvitation();
  const [failure, setFailure] = useState<unknown>();
  const [link, setLink] = useState<{ url: string; expiresAt: string }>();
  const setupState = employee.account?.setupState;
  const endsTemporaryPassword =
    setupState === 'TEMPORARY_PASSWORD' || setupState === 'TEMPORARY_PASSWORD_EXPIRED';

  function close() {
    send.reset();
    setLink(undefined);
    setFailure(undefined);
    onOpenChange(false);
  }

  function create() {
    setFailure(undefined);
    send.mutate(
      { employeeId: employee.id, delivery: 'LINK' },
      {
        onSuccess: (invitation) => {
          // The link is in the answer only: keep it on screen, not in the mutation cache.
          send.reset();
          if (invitation.activationUrl) {
            setLink({ url: invitation.activationUrl, expiresAt: invitation.expiresAt });
          } else {
            setFailure(new ApiError({ kind: 'server' }));
          }
        },
        onError: setFailure,
      },
    );
  }

  if (link) {
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        tone="success"
        icon={<Link2 strokeWidth={1.75} />}
        title={t('doneTitle')}
        subtitle={employee.displayName}
        footer={
          <Button variant="primary" onClick={close}>
            {tCommon('close')}
          </Button>
        }
      >
        <div className="flex flex-col gap-12">
          <ShownOnce value={link.url} label={t('label')} kind="link" hint={t('doneHint')} />
          <p>{t('validUntil', { time: expiry(link.expiresAt), name: employee.displayName })}</p>
        </div>
      </Dialog>
    );
  }
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      tone="neutral"
      icon={<Link2 strokeWidth={1.75} />}
      title={t('title', { name: employee.displayName })}
      confirmLabel={t('confirm')}
      pending={send.isPending}
      onConfirm={create}
    >
      <div className="flex flex-col gap-12">
        <p>{t('body')}</p>
        <ul className="flex list-disc flex-col gap-4 pl-16">
          <li>{t('replaces')}</li>
          {endsTemporaryPassword ? <li>{t('endsTemporaryPassword')}</li> : null}
          <li>{t('shareCarefully')}</li>
        </ul>
        {failure ? (
          <Banner tone="danger" title={t('failed')}>
            {failure instanceof ApiError && failure.code === 'RATE_LIMITED'
              ? t('rateLimited')
              : errorMessage(failure)}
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
