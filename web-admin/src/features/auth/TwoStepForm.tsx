'use client';

import { KeyRound, Shield } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { AUTH_ROUTES, withNext } from '@/lib/auth/routes';
import type { SignInResult } from '@/lib/auth/types';
import { AuthCard, AuthHeading, authLinkClasses } from './AuthCard';
import { postAuthRoute } from './api';
import { useFinishSignIn } from './afterSignIn';
import { CODE_LENGTH, CodeInput } from './CodeInput';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';

type Mode = 'code' | 'recovery';

/**
 * Two-step verification: the code from the authenticator app, or one recovery code. The challenge from the
 * password step stays in an HttpOnly cookie on the dashboard server; this page only sends the code.
 */
export function TwoStepForm({ next }: { next?: string }) {
  const t = useTranslations('auth.twoStep');
  const tExpired = useTranslations('auth.temporaryPasswordExpired');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const finish = useFinishSignIn(next);
  const [mode, setMode] = useState<Mode>('code');
  const [code, setCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  /** The challenge is used up (too many wrong codes, expired, account locked): only "Back to sign in" is left. */
  const [restart, setRestart] = useState<AuthNotice | null>(null);
  const [pending, setPending] = useState(false);
  const signInHref = withNext(AUTH_ROUTES.signIn, next) as Route;

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setFieldError(undefined);
    setNotice(null);
  }

  function showFailure(error: ApiError) {
    switch (error.code) {
      case 'AUTH_MFA_INVALID':
        if (error.remainingAttempts === 0) {
          setRestart({ tone: 'danger', title: t('restartTitle'), body: t('restartBody') });
          return;
        }
        setCode('');
        setNotice({
          tone: 'danger',
          title: mode === 'code' ? t('invalidCodeTitle') : t('invalidRecoveryTitle'),
          body:
            error.remainingAttempts !== undefined
              ? t('attemptsLeft', { count: error.remainingAttempts })
              : t('invalidBody'),
        });
        return;
      case 'AUTH_ACCOUNT_LOCKED':
        setRestart({ tone: 'danger', title: t('lockedTitle'), body: t('lockedBody') });
        return;
      case 'AUTH_ACCOUNT_DISABLED':
        setRestart({ tone: 'danger', title: t('disabledTitle'), body: t('disabledBody') });
        return;
      case 'AUTH_TEMPORARY_PASSWORD_EXPIRED':
        setRestart({ tone: 'danger', title: tExpired('title'), body: tExpired('body') });
        return;
      case 'RATE_LIMITED':
        setNotice({ tone: 'danger', title: t('rateLimitedTitle'), body: t('rateLimitedBody') });
        return;
      case 'VALIDATION_FAILED':
        setFieldError(fieldMessage(error.fieldErrors[0]?.code));
        return;
      default:
        setNotice({
          tone: 'danger',
          title: t('failedTitle'),
          body: errorMessage(error),
          reference: error.reference,
        });
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recovery = recoveryCode.trim();
    if (mode === 'code' && code.length !== CODE_LENGTH) {
      setFieldError(t('codeRequired'));
      return;
    }
    if (mode === 'recovery' && !recovery) {
      setFieldError(t('recoveryRequired'));
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      const result = await postAuthRoute<SignInResult>(
        '/api/auth/mfa/verify',
        mode === 'code' ? { code } : { recoveryCode: recovery },
      );
      finish(result);
    } catch (thrown) {
      setPending(false);
      showFailure(ApiError.fromThrown(thrown));
    }
  }

  if (restart) {
    return (
      <AuthCard>
        <AuthHeading icon={<Shield strokeWidth={1.75} />} title={t('title')} />
        <NoticeBanner notice={restart} />
        <Button asChild variant="primary" size="large" fullWidth>
          <Link href={signInHref}>{t('backToSignIn')}</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthHeading
        icon={mode === 'code' ? <Shield strokeWidth={1.75} /> : <KeyRound strokeWidth={1.75} />}
        title={t('title')}
        subtitle={mode === 'code' ? t('subtitle') : t('recoverySubtitle')}
      />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-20">
        {mode === 'code' ? (
          <Field label={t('codeLabel')} hideLabel error={fieldError}>
            <CodeInput
              value={code}
              onChange={(value) => {
                setCode(value);
                setFieldError(undefined);
              }}
              disabled={pending}
              autoFocus
            />
          </Field>
        ) : (
          <Field label={t('recoveryLabel')} error={fieldError}>
            <Input
              value={recoveryCode}
              onChange={(event) => {
                setRecoveryCode(event.target.value);
                setFieldError(undefined);
              }}
              leadingIcon={<KeyRound strokeWidth={1.75} />}
              disabled={pending}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
            />
          </Field>
        )}
        <Button type="submit" variant="primary" size="large" fullWidth loading={pending}>
          {pending ? t('submitting') : t('submit')}
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-12">
        <button
          type="button"
          className={authLinkClasses}
          disabled={pending}
          onClick={() => switchMode(mode === 'code' ? 'recovery' : 'code')}
        >
          {mode === 'code' ? t('useRecovery') : t('useCode')}
        </button>
        <Link href={signInHref} className={authLinkClasses}>
          {t('backToSignIn')}
        </Link>
      </div>
    </AuthCard>
  );
}
