'use client';

import { useMutation } from '@tanstack/react-query';
import { Copy, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/button/Button';
import { IconButton } from '@/components/button/IconButton';
import { Spinner } from '@/components/button/Spinner';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import type { components } from '@/api/schema';
import { useSignOut } from '@/features/shell/useSignOut';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { AuthCard, AuthHeading, authLinkClasses } from './AuthCard';
import { postAuthRoute } from './api';
import { useContinueToNext } from './afterSignIn';
import { CODE_LENGTH, CodeInput } from './CodeInput';
import { QrCode } from './QrCode';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';
import { formatSecret, recoveryCodesText } from './secret';

type MfaSetup = components['schemas']['MfaSetupResponse'];

/**
 * Setting up two-step sign-in when the company requires it for this account (not drawn; built from the
 * sign-in card): add the key to an authenticator app, confirm one code, save the recovery codes, continue.
 */
export function TwoStepSetup({ next }: { next?: string }) {
  const t = useTranslations('auth.twoStepSetup');
  const errorMessage = useErrorMessage();
  const continueToNext = useContinueToNext(next);
  const { signOut, pending: signingOut } = useSignOut();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();

  const setup = useMutation({ mutationFn: () => unwrap(api.POST('/api/v1/auth/mfa/setup')) });
  const { mutate: startSetup } = setup;
  const started = useRef(false);
  useEffect(() => {
    // Each start replaces an unconfirmed secret, so start once per visit.
    if (started.current) return;
    started.current = true;
    startSetup();
  }, [startSetup]);

  const finish = useMutation({
    mutationFn: () => postAuthRoute<undefined>('/api/auth/session/refresh'),
    onSuccess: continueToNext,
  });

  return (
    <AuthCard>
      <AuthHeading
        icon={<ShieldCheck strokeWidth={1.75} />}
        title={recoveryCodes ? t('recoveryTitle') : t('title')}
        subtitle={recoveryCodes ? t('recoveryBody') : t('subtitle')}
      />
      {recoveryCodes ? (
        <RecoveryCodes
          codes={recoveryCodes}
          onContinue={() => finish.mutate()}
          continuing={finish.isPending}
          error={finish.error ? ApiError.fromThrown(finish.error) : undefined}
        />
      ) : setup.isPending || setup.isIdle ? (
        <p role="status" className="flex items-center gap-8 fga-body-default text-admin-text-tertiary">
          <Spinner />
          {t('loading')}
        </p>
      ) : setup.isError ? (
        <Banner
          tone="danger"
          title={t('loadFailedTitle')}
          actions={
            <Button size="small" onClick={() => setup.mutate()}>
              {t('retry')}
            </Button>
          }
        >
          {errorMessage(setup.error)}
        </Banner>
      ) : (
        <SetupSteps setup={setup.data} onConfirmed={setRecoveryCodes} />
      )}
      <div className="flex justify-end">
        <button
          type="button"
          className={authLinkClasses}
          disabled={signingOut}
          onClick={() => void signOut()}
        >
          {t('signOut')}
        </button>
      </div>
    </AuthCard>
  );
}

export function SetupSteps({
  setup,
  onConfirmed,
}: {
  setup: MfaSetup;
  onConfirmed: (codes: string[]) => void;
}) {
  const t = useTranslations('auth.twoStepSetup');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);

  const confirm = useMutation({
    mutationFn: (value: string) =>
      unwrap(api.POST('/api/v1/auth/mfa/setup/confirm', { body: { code: value } })),
    onSuccess: (response) => onConfirmed(response.recoveryCodes),
    onError: (thrown) => {
      const error = ApiError.fromThrown(thrown);
      if (error.code === 'VALIDATION_FAILED') {
        const codeError = error.fieldErrors.find((f) => f.field === 'code');
        setFieldError(codeError?.code === 'INVALID' ? t('codeInvalid') : fieldMessage(codeError?.code));
        setCode('');
        return;
      }
      setNotice({
        tone: 'danger',
        title: t('confirmFailedTitle'),
        body: errorMessage(error),
        reference: error.reference,
      });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== CODE_LENGTH) {
      setFieldError(t('codeRequired'));
      return;
    }
    setNotice(null);
    confirm.mutate(code);
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(setup.secret);
      notify.success(t('secretCopied'));
    } catch {
      // Clipboard access can be refused by the browser; the key stays on screen to copy by hand.
      notify.error(t('copyFailed'));
    }
  }

  return (
    <>
      <section className="flex flex-col gap-10">
        <h2 className="fga-heading-card text-text-primary">{t('step1')}</h2>
        <p className="fga-body-default text-admin-text-secondary">{t('step1Body')}</p>
        <div className="flex justify-center rounded-card border border-admin-border-default p-12">
          <QrCode value={setup.otpauthUri} label={t('qrLabel')} />
        </div>
        <div className="flex items-center gap-8 rounded-card border border-admin-border-default bg-admin-surface-subtle py-6 pr-6 pl-12">
          <span className="min-w-0 flex-1 fga-body-strong break-all text-text-primary tabular-nums select-all">
            {formatSecret(setup.secret)}
          </span>
          <IconButton
            label={t('copySecret')}
            icon={<Copy strokeWidth={1.75} />}
            onClick={() => void copySecret()}
          />
        </div>
        <p className="fga-caption text-admin-text-tertiary">
          {t('secretDetails', {
            account: setup.accountName,
            issuer: setup.issuer,
            digits: setup.digits,
            seconds: setup.periodSeconds,
          })}
        </p>
        <a href={setup.otpauthUri} className={`inline-flex items-center gap-6 self-start ${authLinkClasses}`}>
          <ExternalLink aria-hidden className="size-14" strokeWidth={1.75} />
          {t('openApp')}
        </a>
      </section>
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-20">
        <Field label={t('step2')} error={fieldError}>
          <CodeInput
            value={code}
            onChange={(value) => {
              setCode(value);
              setFieldError(undefined);
            }}
            disabled={confirm.isPending}
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          size="large"
          fullWidth
          loading={confirm.isPending}
          className="fg-body-small"
        >
          {confirm.isPending ? t('confirming') : t('confirm')}
        </Button>
      </form>
    </>
  );
}

export function RecoveryCodes({
  codes,
  onContinue,
  continuing,
  error,
}: {
  codes: string[];
  onContinue: () => void;
  continuing: boolean;
  error?: ApiError;
}) {
  const t = useTranslations('auth.twoStepSetup');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [saved, setSaved] = useState(false);
  const text = recoveryCodesText(t('codesFileHeading', { app: common('appName') }), codes);

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(text);
      notify.success(t('codesCopied'));
    } catch {
      // Clipboard access can be refused by the browser; the codes stay on screen and can be downloaded.
      notify.error(t('copyFailed'));
    }
  }

  function downloadCodes() {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = t('codesFileName');
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <ul
        aria-label={t('recoveryListLabel')}
        className="grid grid-cols-2 gap-x-16 gap-y-8 rounded-card border border-admin-border-default bg-admin-surface-subtle p-12"
      >
        {codes.map((code) => (
          <li key={code} className="fga-body-strong text-text-primary tabular-nums select-all">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-8">
        <Button icon={<Copy strokeWidth={1.75} />} onClick={() => void copyCodes()}>
          {t('copyCodes')}
        </Button>
        <Button icon={<Download strokeWidth={1.75} />} onClick={downloadCodes}>
          {t('downloadCodes')}
        </Button>
      </div>
      <Checkbox checked={saved} onCheckedChange={setSaved} label={t('savedConfirm')} />
      {error ? (
        <NoticeBanner
          notice={{
            tone: 'danger',
            title: t('continueFailedTitle'),
            body: errorMessage(error),
            reference: error.reference,
          }}
        />
      ) : null}
      <Button
        variant="primary"
        size="large"
        fullWidth
        disabled={!saved}
        loading={continuing}
        onClick={onContinue}
        className="fg-body-small"
      >
        {continuing ? t('continuing') : t('continue')}
      </Button>
    </>
  );
}
