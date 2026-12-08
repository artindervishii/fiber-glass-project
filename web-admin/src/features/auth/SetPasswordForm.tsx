'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck, KeyRound, Link2Off, Smartphone, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { components } from '@/api/schema';
import { Button } from '@/components/button/Button';
import { Spinner } from '@/components/button/Spinner';
import { Field } from '@/components/form/Field';
import { PasswordInput } from '@/components/form/Input';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { AuthCard, AuthHeading } from './AuthCard';
import { postAuthRoute } from './api';
import { type AuthNotice, NoticeBanner } from './NoticeBanner';
import { newPasswordSchema, type PasswordLimits, usePasswordText } from './passwordPolicy';

type TokenInfo = components['schemas']['PasswordTokenInfoResponse'];
export type LinkPurpose = TokenInfo['purpose'];

/** The token of a set-password link: `#token=…` in the address. Fragments never reach a server or its logs. */
export function tokenFromHash(hash: string): string | undefined {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim();
  return value ? value : undefined;
}

/**
 * Removes the fragment from the address. Without state of our own, Next.js's history integration adopts the new
 * address too, so a later refresh (a language switch) doesn't write the token back.
 */
function clearAddressFragment() {
  if (!window.location.hash) return;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

/**
 * Reads the link's token and removes it from the address bar and history, so it isn't bookmarked, shared or kept
 * in the browser history. A newer link opened in the same tab changes only the fragment and doesn't reload the
 * page, so it is read when it arrives. `null` while reading, `undefined` when the address had none.
 */
function useLinkToken(): string | undefined | null {
  const [token, setToken] = useState<string | undefined | null>(null);
  const read = useRef(false);
  useEffect(() => {
    if (!read.current) {
      read.current = true;
      setToken(tokenFromHash(window.location.hash));
    }
    // Next.js hooks into the history in an effect of its own, which runs after this one on the first render: the
    // address is cleared once that has happened.
    const clearing = window.setTimeout(clearAddressFragment, 0);
    const onHashChange = () => {
      const value = tokenFromHash(window.location.hash);
      clearAddressFragment();
      if (value) setToken(value);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.clearTimeout(clearing);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);
  return token;
}

function setPasswordSchema(
  limits: PasswordLimits,
  m: { required: string; tooShort: string; tooLong: string; mismatch: string },
) {
  return z
    .object({
      newPassword: newPasswordSchema(limits, m),
      repeatPassword: z.string().min(1, m.required),
    })
    .refine((v) => v.repeatPassword === v.newPassword, { path: ['repeatPassword'], message: m.mismatch });
}

type SetPasswordValues = z.infer<ReturnType<typeof setPasswordSchema>>;

/**
 * The page behind password-reset and invitation emails (not drawn; built from the sign-in card): check the link,
 * greet the person, let them choose a password, then send them to sign in.
 */
export function SetPasswordForm({ purpose }: { purpose: LinkPurpose }) {
  const t = useTranslations('auth.setPassword');
  const errorMessage = useErrorMessage();
  const token = useLinkToken();

  const info = useQuery({
    queryKey: ['password-link', token],
    queryFn: () => postAuthRoute<TokenInfo>('/api/auth/password/token-info', { token }),
    enabled: typeof token === 'string',
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  if (token === undefined) return <LinkInvalid purpose={purpose} />;
  if (token === null || info.isPending) {
    return (
      <AuthCard>
        <p role="status" className="flex items-center gap-8 fga-body-default text-admin-text-tertiary">
          <Spinner />
          {t('checking')}
        </p>
      </AuthCard>
    );
  }
  if (info.isError) {
    const error = ApiError.fromThrown(info.error);
    if (error.code === 'AUTH_RESET_TOKEN_INVALID') return <LinkInvalid purpose={purpose} />;
    return (
      <AuthCard>
        <AuthHeading title={t('checkFailedTitle')} />
        <NoticeBanner
          notice={
            error.code === 'RATE_LIMITED'
              ? { tone: 'danger', title: t('rateLimitedTitle'), body: t('rateLimitedBody') }
              : { tone: 'danger', title: errorMessage(error), reference: error.reference }
          }
        />
        <Button variant="primary" size="large" fullWidth onClick={() => void info.refetch()}>
          {t('retry')}
        </Button>
      </AuthCard>
    );
  }
  // Keyed by the token: a newer link starts with an empty form.
  return <ChoosePassword key={token} token={token} info={info.data} />;
}

function ChoosePassword({ token, info }: { token: string; info: TokenInfo }) {
  const t = useTranslations('auth.setPassword');
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [linkSpent, setLinkSpent] = useState(false);
  const invitation = info.purpose === 'INVITATION';
  const password = usePasswordText({ min: info.passwordMinLength, max: info.passwordMaxLength });

  const schema = useMemo(
    () =>
      setPasswordSchema(
        { min: info.passwordMinLength, max: info.passwordMaxLength },
        { ...password.schemaMessages, mismatch: t('mismatch') },
      ),
    [info.passwordMinLength, info.passwordMaxLength, password.schemaMessages, t],
  );
  const form = useForm<SetPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', repeatPassword: '' },
  });
  const { errors } = form.formState;

  const save = useMutation({
    mutationFn: (values: SetPasswordValues) =>
      postAuthRoute<undefined>('/api/auth/password/reset', { token, newPassword: values.newPassword }),
    onError: (thrown) => {
      const error = ApiError.fromThrown(thrown);
      if (error.code === 'AUTH_RESET_TOKEN_INVALID') {
        setLinkSpent(true);
        return;
      }
      const passwordError = error.fieldErrors.find((f) => f.field === 'newPassword');
      if (error.code === 'VALIDATION_FAILED' && passwordError) {
        form.setError('newPassword', {
          type: 'server',
          message: password.forCode(passwordError.code, t('notAllowed')),
        });
        setNotice(null);
        return;
      }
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

  if (linkSpent) return <LinkInvalid purpose={info.purpose} />;
  if (save.isSuccess) {
    if (invitation && !info.dashboardAccess) {
      return (
        <AuthCard>
          <AuthHeading
            icon={<Smartphone strokeWidth={1.75} />}
            tone="success"
            title={t('invitationDoneTitle')}
            subtitle={t('invitationDoneAppBody', {
              company: info.companyName,
              login: info.employeeNumber ?? info.login,
            })}
          />
          <p className="fga-body-default text-admin-text-tertiary">{t('invitationDoneAppNote')}</p>
        </AuthCard>
      );
    }
    return (
      <AuthCard>
        <AuthHeading
          icon={<CircleCheck strokeWidth={1.75} />}
          tone="success"
          title={invitation ? t('invitationDoneTitle') : t('resetDoneTitle')}
          subtitle={
            invitation
              ? t('invitationDoneBody', { login: info.login })
              : t('resetDoneBody', { login: info.login })
          }
        />
        <Button asChild variant="primary" size="large" fullWidth>
          <Link href={AUTH_ROUTES.signIn}>{t('goToSignIn')}</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthHeading
        icon={invitation ? <UserRound strokeWidth={1.75} /> : <KeyRound strokeWidth={1.75} />}
        title={invitation ? t('invitationTitle', { name: info.displayName }) : t('resetTitle')}
        subtitle={
          invitation
            ? t('invitationBody', { company: info.companyName, login: info.login })
            : t('resetBody', { name: info.displayName, login: info.login })
        }
      />
      {notice ? <NoticeBanner notice={notice} /> : null}
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setNotice(null);
          save.mutate(values);
        })}
        className="flex flex-col gap-20"
      >
        {/* Lets password managers file the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" value={info.login} readOnly hidden />
        <fieldset disabled={save.isPending} className="flex min-w-0 flex-col gap-20">
          <Field label={t('new')} hint={password.hint} error={errors.newPassword?.message}>
            <PasswordInput {...form.register('newPassword')} autoComplete="new-password" autoFocus />
          </Field>
          <Field label={t('repeat')} error={errors.repeatPassword?.message}>
            <PasswordInput {...form.register('repeatPassword')} autoComplete="new-password" />
          </Field>
        </fieldset>
        <Button type="submit" variant="primary" size="large" fullWidth loading={save.isPending}>
          {save.isPending ? t('saving') : invitation ? t('invitationSubmit') : t('resetSubmit')}
        </Button>
      </form>
      <p className="text-center fga-caption text-admin-text-tertiary">
        {t('validUntil', {
          time: format.dateTime(new Date(info.expiresAt), { dateStyle: 'medium', timeStyle: 'short' }),
        })}
      </p>
    </AuthCard>
  );
}

function LinkInvalid({ purpose }: { purpose: LinkPurpose }) {
  const t = useTranslations('auth.setPassword');
  const invitation = purpose === 'INVITATION';
  return (
    <AuthCard>
      <AuthHeading
        icon={<Link2Off strokeWidth={1.75} />}
        tone="warning"
        title={t('invalidTitle')}
        subtitle={invitation ? t('invalidInvitationBody') : t('invalidResetBody')}
      />
      {invitation ? (
        <Button asChild variant="primary" size="large" fullWidth>
          <Link href={AUTH_ROUTES.signIn}>{t('goToSignIn')}</Link>
        </Button>
      ) : (
        <>
          <Button asChild variant="primary" size="large" fullWidth>
            <Link href={AUTH_ROUTES.forgotPassword}>{t('requestNewLink')}</Link>
          </Button>
          <Button asChild size="large" fullWidth>
            <Link href={AUTH_ROUTES.signIn}>{t('goToSignIn')}</Link>
          </Button>
        </>
      )}
    </AuthCard>
  );
}
