'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Clock, Lock, Mail } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Checkbox } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input, PasswordInput } from '@/components/form/Input';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { AUTH_ROUTES, withNext } from '@/lib/auth/routes';
import type { SignInResult } from '@/lib/auth/types';
import { AuthCard, AuthHeading, authLinkClasses, AuthNote } from './AuthCard';
import { postAuthRoute } from './api';
import { useFinishSignIn } from './afterSignIn';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';

/** The backend tells the remaining attempts on every failure; the card mentions them from three down. */
const ATTEMPTS_WARNING_FROM = 3;

function signInSchema(messages: { login: string; password: string; tooLong: string }) {
  return z.object({
    login: z.string().trim().min(1, messages.login).max(254, messages.tooLong),
    password: z.string().min(1, messages.password).max(128, messages.tooLong),
    remember: z.boolean(),
  });
}

type SignInValues = z.infer<ReturnType<typeof signInSchema>>;

export interface SignInFormProps {
  /** Page to open after signing in (validated again before use). */
  next?: string;
  /** "Session expired": the same form with the "You were signed out" banner. */
  sessionExpired?: boolean;
  /** With sessionExpired: the browser signed out after this many minutes without input. */
  idleMinutes?: number;
}

/** "30 minutes", "12 hours", "1 hour 30 minutes". */
function useIdleDuration(): (minutes: number) => string {
  const t = useTranslations('auth.sessionExpired.duration');
  return (minutes) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return t('minutes', { count: rest });
    return rest === 0 ? t('hours', { count: hours }) : t('hoursMinutes', { hours, minutes: rest });
  };
}

/** Sign in, Invalid credentials, Signing in and Session expired from the Authentication board. */
export function SignInForm({ next, sessionExpired = false, idleMinutes }: SignInFormProps) {
  const t = useTranslations('auth');
  const idleDuration = useIdleDuration();
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const router = useRouter();
  const finish = useFinishSignIn(next);
  const [notice, setNotice] = useState<AuthNotice | null>(
    sessionExpired
      ? {
          tone: 'info',
          icon: Clock,
          title: t('sessionExpired.title'),
          body: idleMinutes
            ? t('sessionExpired.idleBody', { duration: idleDuration(idleMinutes) })
            : t('sessionExpired.body'),
        }
      : null,
  );
  const [rejected, setRejected] = useState(false);
  const [pending, setPending] = useState(false);

  const schema = useMemo(
    () =>
      signInSchema({
        login: t('signIn.loginRequired'),
        password: t('signIn.passwordRequired'),
        tooLong: fieldMessage('TOO_LONG'),
      }),
    [t, fieldMessage],
  );
  const form = useForm<SignInValues>({
    resolver: zodResolver(schema),
    defaultValues: { login: '', password: '', remember: false },
  });
  const { errors } = form.formState;

  // After wrong credentials the password field is marked; focus it once the form is enabled again.
  useEffect(() => {
    if (rejected && !pending) form.setFocus('password', { shouldSelect: true });
  }, [form, pending, rejected]);

  function showFailure(error: ApiError) {
    switch (error.code) {
      case 'AUTH_INVALID_CREDENTIALS': {
        const remaining = error.remainingAttempts;
        setRejected(true);
        setNotice({
          tone: 'danger',
          title: t('signIn.invalidTitle'),
          body:
            remaining !== undefined && remaining <= ATTEMPTS_WARNING_FROM
              ? t('signIn.attemptsLeft', { count: remaining })
              : t('signIn.invalidBody'),
        });
        return;
      }
      case 'AUTH_ACCOUNT_LOCKED':
        setNotice({ tone: 'danger', title: t('signIn.lockedTitle'), body: t('signIn.lockedBody') });
        return;
      case 'AUTH_ACCOUNT_DISABLED':
        setNotice({ tone: 'danger', title: t('signIn.disabledTitle'), body: t('signIn.disabledBody') });
        return;
      case 'AUTH_TEMPORARY_PASSWORD_EXPIRED':
        setNotice({
          tone: 'danger',
          title: t('temporaryPasswordExpired.title'),
          body: t('temporaryPasswordExpired.body'),
        });
        return;
      case 'RATE_LIMITED':
        setNotice({ tone: 'danger', title: t('signIn.rateLimitedTitle'), body: t('signIn.rateLimitedBody') });
        return;
      case 'VALIDATION_FAILED':
        if (applyFieldErrors(error, form.setError, fieldMessage, ['login', 'password'])) {
          setNotice(null);
          return;
        }
        break;
      default:
        break;
    }
    setNotice({
      tone: 'danger',
      title: t('signIn.failedTitle'),
      body: errorMessage(error),
      reference: error.reference,
    });
  }

  async function onSubmit(values: SignInValues) {
    setNotice(null);
    setRejected(false);
    setPending(true);
    try {
      const result = await postAuthRoute<SignInResult>('/api/auth/login', values);
      // Stay in "Signing in…" while the next page loads.
      finish(result);
    } catch (thrown) {
      const error = ApiError.fromThrown(thrown);
      if (error.code === 'AUTH_MFA_REQUIRED') {
        router.push(withNext(AUTH_ROUTES.twoStep, next) as Route);
        return;
      }
      setPending(false);
      showFailure(error);
    }
  }

  return (
    <AuthCard>
      <AuthHeading title={t('signIn.title')} subtitle={t('signIn.subtitle')} />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-20">
        <fieldset disabled={pending} className="flex min-w-0 flex-col gap-20">
          <Field label={t('signIn.login')} error={errors.login?.message}>
            <Input
              {...form.register('login')}
              leadingIcon={<Mail strokeWidth={1.75} />}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </Field>
          <Field label={t('signIn.password')} error={errors.password?.message}>
            <PasswordInput
              {...form.register('password', { onChange: () => setRejected(false) })}
              leadingIcon={<Lock strokeWidth={1.75} />}
              autoComplete="current-password"
              invalid={rejected || Boolean(errors.password)}
            />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-8">
            <Controller
              control={form.control}
              name="remember"
              render={({ field }) => (
                <Checkbox
                  name={field.name}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  label={t('signIn.remember')}
                  disabled={pending}
                />
              )}
            />
            <Link href={AUTH_ROUTES.forgotPassword} className={authLinkClasses}>
              {t('signIn.forgot')}
            </Link>
          </div>
        </fieldset>
        <Button type="submit" variant="primary" size="large" fullWidth loading={pending}>
          {pending ? t('signIn.submitting') : t('signIn.submit')}
        </Button>
      </form>
      <AuthNote icon={<Lock aria-hidden strokeWidth={1.75} />}>{t('signIn.accountsNote')}</AuthNote>
    </AuthCard>
  );
}
