'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldCheck, ShieldOff, UserRoundX } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { SearchInput } from '@/components/form/Input';
import { Dialog } from '@/components/overlay/Dialog';
import { CODE_LENGTH, CodeInput } from '@/features/auth/CodeInput';
import { RecoveryCodes, SetupSteps } from '@/features/auth/TwoStepSetup';
import { useDebounced } from '@/features/search/api';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { cn } from '@/lib/cn';
import {
  type MfaStatus,
  settingsKeys,
  useDisableMyMfa,
  useEmployeeAccount,
  useNewRecoveryCodes,
  useResetEmployeeMfa,
} from './api';

/**
 * The signed-in account's own two-step verification from Settings · Security: set it up when it is off;
 * when it is on, replace the recovery codes or turn it off (both need a current code, and turning it off is
 * refused when the company requires it for this account).
 */
export function OwnTwoStepDialog({
  open,
  onOpenChange,
  status,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: MfaStatus;
}) {
  const t = useTranslations('settings.security.manage');
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      icon={<ShieldCheck strokeWidth={1.75} />}
      tone="accent"
      title={status.enabled ? t('title') : t('setupTitle')}
      subtitle={t('subtitle')}
    >
      {open ? (
        status.enabled ? (
          <ManageTwoStep status={status} onDone={() => onOpenChange(false)} />
        ) : (
          <SetUpTwoStep onDone={() => onOpenChange(false)} />
        )
      ) : null}
    </Dialog>
  );
}

function SetUpTwoStep({ onDone }: { onDone: () => void }) {
  const t = useTranslations('settings.security.manage');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [codes, setCodes] = useState<string[]>();
  const setup = useMutation({ mutationFn: () => unwrap(api.POST('/api/v1/auth/mfa/setup')) });
  const { mutate: startSetup } = setup;
  const started = useRef(false);
  useEffect(() => {
    // Each start replaces an unconfirmed secret, so start once per opening.
    if (started.current) return;
    started.current = true;
    startSetup();
  }, [startSetup]);

  if (codes) {
    return (
      <div className="flex flex-col gap-16">
        <RecoveryCodes
          codes={codes}
          continuing={false}
          onContinue={() => {
            notify.success(t('setupDone'));
            onDone();
          }}
        />
      </div>
    );
  }
  if (setup.isError) {
    return (
      <Banner
        tone="danger"
        title={t('setupFailed', { reason: errorMessage(setup.error) })}
        actions={
          <Button size="small" onClick={() => setup.mutate()}>
            {t('retry')}
          </Button>
        }
      />
    );
  }
  if (!setup.data) {
    return (
      <p role="status" className="flex items-center gap-8 fga-body-default text-admin-text-tertiary">
        <Spinner />
        {t('preparing')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-20">
      <SetupSteps
        setup={setup.data}
        onConfirmed={(recoveryCodes) => {
          void queryClient.invalidateQueries({ queryKey: settingsKeys.mfa });
          setCodes(recoveryCodes);
        }}
      />
    </div>
  );
}

function ManageTwoStep({ status, onDone }: { status: MfaStatus; onDone: () => void }) {
  const t = useTranslations('settings.security.manage');
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [codes, setCodes] = useState<string[]>();
  const disable = useDisableMyMfa();
  const replace = useNewRecoveryCodes();
  const pending = disable.isPending || replace.isPending;

  function withCode(action: (code: string) => void) {
    if (code.length !== CODE_LENGTH) {
      setCodeError(t('codeRequired'));
      return;
    }
    setCodeError(undefined);
    action(code);
  }

  function onError(thrown: unknown) {
    const error = ApiError.fromThrown(thrown);
    if (error.code === 'AUTH_MFA_INVALID' || error.code === 'VALIDATION_FAILED') {
      setCodeError(t('codeInvalid'));
      setCode('');
      return;
    }
    notify.error(
      error.code === 'FORBIDDEN' ? t('turnOffRequired') : t('failed', { reason: errorMessage(error) }),
    );
  }

  if (codes) {
    return (
      <div className="flex flex-col gap-16">
        <p className="fga-body-strong text-text-primary">{t('newCodesTitle')}</p>
        <RecoveryCodes codes={codes} continuing={false} onContinue={onDone} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-16">
      <p className="fga-body-default text-admin-text-secondary">
        {status.enabledAt
          ? `${t('status', { date: format.dateTime(new Date(status.enabledAt), { dateStyle: 'medium' }) })} · `
          : null}
        {t('codesLeft', { count: status.recoveryCodesRemaining })}
      </p>
      <Field label={t('codeLabel')} hint={t('codeHint')} error={codeError}>
        <CodeInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setCodeError(undefined);
          }}
          disabled={pending}
          autoFocus
        />
      </Field>
      <div className="flex flex-wrap gap-8">
        <Button
          icon={<KeyRound strokeWidth={1.75} />}
          loading={replace.isPending}
          disabled={pending}
          onClick={() =>
            withCode((value) =>
              replace.mutate(value, { onSuccess: (r) => setCodes(r.recoveryCodes), onError }),
            )
          }
        >
          {t('newCodes')}
        </Button>
        <Button
          variant="dangerTonal"
          icon={<ShieldOff strokeWidth={1.75} />}
          loading={disable.isPending}
          disabled={pending || status.required}
          onClick={() =>
            withCode((value) =>
              disable.mutate(value, {
                onSuccess: () => {
                  notify.success(t('turnedOff'));
                  onDone();
                },
                onError,
              }),
            )
          }
        >
          {t('turnOff')}
        </Button>
      </div>
      <p className="fga-caption text-admin-text-tertiary">
        {status.required ? t('turnOffRequired') : t('newCodesBody')}
      </p>
    </div>
  );
}

type EmployeeSummary = {
  id: string;
  displayName: string;
  employeeNumber: string;
  team?: { name: string };
};

/**
 * Reset an employee's two-step verification (employees.manage), for a lost phone: pick the employee, check
 * that it is set up, confirm. They set it up again at their next sign-in.
 */
export function ResetTwoStepDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('settings.security.resetDialog');
  const tCommon = useTranslations('common.actions');
  const tLoading = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [picked, setPicked] = useState<EmployeeSummary>();
  const reset = useResetEmployeeMfa();
  const account = useEmployeeAccount(open ? picked?.id : undefined);
  const mfaEnabled = account.data?.account?.mfaEnabled === true;

  function close(next: boolean) {
    if (!next) {
      setPicked(undefined);
      reset.reset();
    }
    onOpenChange(next);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="wide"
      tone="warning"
      icon={<UserRoundX strokeWidth={1.75} />}
      title={t('title')}
      subtitle={t('subtitle')}
      busy={reset.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)} disabled={reset.isPending}>
            {tCommon('cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={!picked || !mfaEnabled}
            loading={reset.isPending}
            onClick={() => {
              if (!picked) return;
              reset.mutate(picked.id, {
                onSuccess: () => {
                  notify.success(t('done', { name: picked.displayName }));
                  close(false);
                },
                onError: (thrown) => {
                  const error = ApiError.fromThrown(thrown);
                  notify.error(
                    error.code === 'FORBIDDEN'
                      ? t('forbidden')
                      : error.isConflict
                        ? t('statusOff')
                        : t('failed', { reason: errorMessage(error) }),
                  );
                },
              });
            }}
          >
            {t('confirm')}
          </Button>
        </>
      }
    >
      {open ? (
        <div className="flex flex-col gap-16">
          <EmployeePicker picked={picked} onPick={setPicked} />
          {picked ? (
            account.isPending ? (
              <p role="status" className="flex items-center gap-8 text-admin-text-tertiary">
                <Spinner />
                {tLoading('loading')}
              </p>
            ) : account.isError ? (
              <Banner tone="danger" title={t('loadFailed')}>
                {errorMessage(account.error)}
              </Banner>
            ) : !account.data.account ? (
              <Banner tone="info" title={t('noAccount')} />
            ) : mfaEnabled ? (
              <Banner tone="warning" icon={ShieldCheck} title={t('statusOn')} />
            ) : (
              <Banner tone="info" title={t('statusOff')} />
            )
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}

function EmployeePicker({
  picked,
  onPick,
}: {
  picked?: EmployeeSummary;
  onPick: (employee: EmployeeSummary) => void;
}) {
  const t = useTranslations('settings.security.resetDialog');
  const errorMessage = useErrorMessage();
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 200);
  const query = useQuery({
    queryKey: ['settings', 'employee-search', search],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { search, active: true, page: 0, size: 6, sort: ['lastName,asc'] } },
          signal,
        }),
      ),
    enabled: search.length >= 2,
  });

  return (
    <div className="flex flex-col gap-8">
      <Field label={t('employee')}>
        <SearchInput value={text} onValueChange={setText} placeholder={t('search')} size="form" autoFocus />
      </Field>
      {search.length < 2 ? null : query.isPending ? (
        <p role="status" className="flex items-center gap-8 fga-body-default text-admin-text-tertiary">
          <Spinner />
          {t('searching')}
        </p>
      ) : query.isError ? (
        <p role="alert" className="fga-body-default text-status-danger-text">
          {t('searchFailed', { reason: errorMessage(query.error) })}
        </p>
      ) : query.data.items.length === 0 ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('noMatches')}</p>
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-card border border-admin-border-default">
          {query.data.items.map((employee) => {
            const selected = picked?.id === employee.id;
            return (
              <li key={employee.id} className="border-t border-admin-border-default first:border-t-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onPick(employee)}
                  className={cn(
                    'flex w-full items-center gap-10 px-12 py-8 text-left outline-none',
                    'hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring',
                    selected && 'bg-accent-subtle',
                  )}
                >
                  <Avatar name={employee.displayName} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate fga-body-default text-text-primary">
                      {employee.displayName}
                    </span>
                    <span className="truncate fga-caption text-admin-text-tertiary">
                      {[employee.employeeNumber, employee.team?.name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
