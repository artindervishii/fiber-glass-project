'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ChevronLeft, Mail } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Banner } from '@/components/feedback/Banner';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { useLanguage } from '@/i18n/useLanguage';
import { AuthCard, AuthHeading, authLinkClasses } from './AuthCard';
import { postAuthRoute } from './api';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';
import { usePasswordPolicy } from './passwordPolicy';

/** Seconds before "Send again" works, so a second email isn't requested before the first could arrive. */
export const RESEND_AFTER_SECONDS = 60;

type ForgotValues = { login: string };

/** `m:ss` for the resend countdown. */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/**
 * Forgot password and Reset link sent (Authentication board). The backend answers the same whether or not the
 * account exists, so the sent screen never says where the link went.
 */
export function ForgotPasswordForm() {
  const t = useTranslations('auth.forgotPassword');
  const locale = useLanguage();
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const [sentTo, setSentTo] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  // How long a reset link works, from the backend; the texts stay general until it is known.
  const minutes = usePasswordPolicy().data?.resetLinkValidMinutes;

  const schema = useMemo(
    () =>
      z.object({
        login: z.string().trim().min(1, t('loginRequired')).max(254, fieldMessage('TOO_LONG')),
      }),
    [t, fieldMessage],
  );
  const form = useForm<ForgotValues>({ resolver: zodResolver(schema), defaultValues: { login: '' } });

  const send = useMutation({
    mutationFn: (login: string) =>
      postAuthRoute<undefined>('/api/auth/password/forgot', { login, language: locale }),
    onSuccess: (_, login) => {
      setNotice(null);
      setSentTo(login);
    },
    onError: (thrown) => {
      const error = ApiError.fromThrown(thrown);
      setNotice(
        error.code === 'RATE_LIMITED'
          ? { tone: 'danger', title: t('rateLimitedTitle'), body: t('rateLimitedBody') }
          : {
              tone: 'danger',
              title: t('failedTitle'),
              body: errorMessage(error),
              reference: error.reference,
            },
      );
    },
  });

  if (sentTo !== undefined) {
    return (
      <ResetLinkSent
        login={sentTo}
        minutes={minutes}
        notice={notice}
        resending={send.isPending}
        onResend={() => send.mutate(sentTo)}
      />
    );
  }

  return (
    <AuthCard>
      <AuthHeading
        title={t('title')}
        subtitle={minutes !== undefined ? t('subtitleMinutes', { minutes }) : t('subtitle')}
      />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setNotice(null);
          send.mutate(values.login.trim());
        })}
        className="flex flex-col gap-20"
      >
        <fieldset disabled={send.isPending} className="flex min-w-0 flex-col gap-20">
          <Field label={t('login')} error={form.formState.errors.login?.message}>
            <Input
              {...form.register('login')}
              leadingIcon={<Mail strokeWidth={1.75} />}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </Field>
        </fieldset>
        <Button type="submit" variant="primary" size="large" fullWidth loading={send.isPending}>
          {send.isPending ? t('sending') : t('submit')}
        </Button>
      </form>
      <Link
        href={AUTH_ROUTES.signIn}
        className={`inline-flex items-center gap-4 self-center ${authLinkClasses}`}
      >
        <ChevronLeft aria-hidden className="size-16" strokeWidth={1.75} />
        {t('backToSignIn')}
      </Link>
      <Banner tone="info" title={t('noEmailTitle')}>
        {t('noEmailBody')}
      </Banner>
    </AuthCard>
  );
}

function ResetLinkSent({
  login,
  minutes,
  notice,
  resending,
  onResend,
}: {
  login: string;
  minutes: number | undefined;
  notice: AuthNotice | null;
  resending: boolean;
  onResend: () => void;
}) {
  const t = useTranslations('auth.forgotPassword');
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const remaining = RESEND_AFTER_SECONDS - (now - sentAt) / 1000;

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  return (
    <AuthCard>
      <AuthHeading
        icon={<Mail strokeWidth={1.75} />}
        tone="success"
        title={t('sentTitle')}
        subtitle={minutes !== undefined ? t('sentBodyMinutes', { login, minutes }) : t('sentBody', { login })}
      />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <Button asChild variant="primary" size="large" fullWidth>
        <Link href={AUTH_ROUTES.signIn}>{t('backToSignIn')}</Link>
      </Button>
      <p className="flex flex-wrap items-center justify-center gap-x-8 fga-body-default text-admin-text-tertiary">
        {t('nothingArrived')}
        {remaining > 0 ? (
          <span className="font-medium text-admin-text-secondary tabular-nums" aria-live="off">
            {t('sendAgainIn', { time: formatCountdown(remaining) })}
          </span>
        ) : (
          <button
            type="button"
            className={authLinkClasses}
            disabled={resending}
            onClick={() => {
              const at = Date.now();
              setSentAt(at);
              setNow(at);
              onResend();
            }}
          >
            {resending ? t('sending') : t('sendAgain')}
          </button>
        )}
      </p>
    </AuthCard>
  );
}
