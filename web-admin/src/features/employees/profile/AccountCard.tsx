'use client';

import { KeyRound, Link2, Mail, MailX, ShieldCheck, ShieldOff, UserCog } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { type StatusTone, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { ActivationLinkDialog, ResetPasswordDialog, ResetTwoStepDialog } from '../AccountDialogs';
import { DeliveryMark, deliveryFailed, SetupStateMark } from '../AccountSetup';
import { type Employee, type Invitation, useRevokeInvitation, useSendInvitation } from '../api';
import { useRoleName } from '../useEmployeeText';
import { RolesDialog } from './RolesDialog';

const INVITATION_TONE: Record<Invitation['status'], StatusTone> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  EXPIRED: 'warning',
  REVOKED: 'neutral',
};

type AccountDialog = 'roles' | 'twoStep' | 'revoke' | 'link' | 'password';

/**
 * Account access: how far the account is set up, the welcome email, two-step sign-in and roles, with the actions
 * an administrator may take. While the employee has not chosen a password: resend the invitation, copy an
 * activation link, revoke it, or issue a new temporary password. Device sessions are not listed: the backend keeps
 * them per account, not per employee view. The card is not drawn beyond the profile's account panel.
 */
export function AccountCard({ employee }: { employee: Employee }) {
  const t = useTranslations('employees.account');
  const format = useFormatter();
  const can = useCan();
  const roleName = useRoleName();
  const errorMessage = useErrorMessage();
  const send = useSendInvitation();
  const revoke = useRevokeInvitation();
  const [dialog, setDialog] = useState<AccountDialog>();
  const manage = can('employees.manage');
  const account = employee.account;
  const time = (instant: string) =>
    format.dateTime(new Date(instant), { dateStyle: 'medium', timeStyle: 'short' });
  const close = (open: boolean) => {
    if (!open) setDialog(undefined);
  };

  if (!account) {
    return (
      <Card title={t('title')}>
        <p className="fga-body-default text-admin-text-tertiary">{t('noAccount')}</p>
      </Card>
    );
  }

  const invitation = account.invitation;
  const setupState = account.setupState;
  // Until the employee has chosen a password, the onboarding actions apply (the backend refuses them after).
  const onboarding = manage && employee.active && setupState !== 'ACTIVE';
  const canEmail = onboarding && Boolean(employee.email);
  const failure = send.error ?? revoke.error;

  const setupDetail = (() => {
    switch (setupState) {
      case 'ACTIVE':
        return t('setupDetail.ACTIVE');
      case 'TEMPORARY_PASSWORD':
        return account.temporaryPasswordExpiresAt
          ? t('setupDetail.TEMPORARY_PASSWORD', { time: time(account.temporaryPasswordExpiresAt) })
          : undefined;
      case 'TEMPORARY_PASSWORD_EXPIRED':
        return t('setupDetail.TEMPORARY_PASSWORD_EXPIRED');
      case 'INVITATION_PENDING':
        return invitation
          ? t('setupDetail.INVITATION_PENDING', { time: time(invitation.expiresAt) })
          : undefined;
      case 'INVITATION_EXPIRED':
        return employee.email
          ? t('setupDetail.INVITATION_EXPIRED', { email: employee.email })
          : t('setupDetail.INVITATION_EXPIRED_NO_EMAIL');
    }
  })();

  const invitationDetail = (() => {
    if (!invitation) return undefined;
    if (invitation.status === 'ACCEPTED' && invitation.acceptedAt) {
      return t('acceptedAt', { time: time(invitation.acceptedAt) });
    }
    return invitation.sentTo
      ? t('sentTo', { email: invitation.sentTo, time: time(invitation.sentAt) })
      : t('linkCreated', { time: time(invitation.sentAt) });
  })();

  return (
    <Card title={t('title')}>
      <div className="flex flex-col gap-16">
        <ul className="flex flex-col gap-12">
          <Item label={t('setup')} value={<SetupStateMark state={setupState} />} detail={setupDetail} />
          <Item
            label={t('signIn')}
            value={
              account.status === 'DISABLED' ? (
                <StatusMark tone="neutral">{t('disabled')}</StatusMark>
              ) : account.lastLoginAt ? (
                t('lastSignIn', { time: time(account.lastLoginAt) })
              ) : (
                t('neverSignedIn')
              )
            }
            detail={t('loginWith', {
              login: account.loginEmail ?? employee.employeeNumber,
              number: employee.employeeNumber,
            })}
          />
          {invitation ? (
            <Item
              label={t('invitation')}
              value={
                invitation.status === 'PENDING' ? (
                  <DeliveryMark status={invitation.deliveryStatus} />
                ) : (
                  <StatusMark tone={INVITATION_TONE[invitation.status]}>
                    {t(`invitationStatus.${invitation.status}`)}
                  </StatusMark>
                )
              }
              detail={invitationDetail}
            />
          ) : null}
          <Item
            label={t('twoStep')}
            value={
              account.mfaEnabled ? (
                <StatusMark tone="success" icon={ShieldCheck}>
                  {t('twoStepOn')}
                </StatusMark>
              ) : (
                <StatusMark tone="neutral" icon={ShieldOff} hollow>
                  {t('twoStepOff')}
                </StatusMark>
              )
            }
          />
          {account.lockedUntil ? (
            <Item label={t('locked')} value={t('lockedUntil', { time: time(account.lockedUntil) })} />
          ) : null}
          <Item
            label={t('roles')}
            value={
              <span className="flex flex-wrap gap-x-8 gap-y-2">
                {employee.roles.map((code, index) => (
                  <span key={code}>
                    {roleName(code)}
                    {index < employee.roles.length - 1 ? ',' : ''}
                  </span>
                ))}
              </span>
            }
          />
        </ul>
        {invitation?.status === 'PENDING' && deliveryFailed(invitation.deliveryStatus) ? (
          <Banner
            tone={invitation.deliveryStatus === 'FAILED' ? 'danger' : 'warning'}
            title={invitation.deliveryStatus === 'FAILED' ? t('failedTitle') : t('notSentTitle')}
          >
            {onboarding
              ? invitation.deliveryStatus === 'FAILED'
                ? t('failedBody')
                : t('notSentBody')
              : t('deliveryProblemReadOnly')}
          </Banner>
        ) : null}
        {failure ? (
          <Banner tone="danger" title={send.isError ? t('inviteFailed') : t('revokeFailed')}>
            {failure instanceof ApiError && failure.code === 'RATE_LIMITED'
              ? t('rateLimited')
              : errorMessage(failure)}
          </Banner>
        ) : null}
        {manage ? (
          <div className="flex flex-wrap gap-8 border-t border-admin-border-default pt-16">
            <Button size="small" icon={<UserCog strokeWidth={1.75} />} onClick={() => setDialog('roles')}>
              {t('changeRoles')}
            </Button>
            {canEmail ? (
              <Button
                size="small"
                icon={<Mail strokeWidth={1.75} />}
                loading={send.isPending}
                onClick={() => {
                  revoke.reset();
                  send.mutate(
                    { employeeId: employee.id, delivery: 'EMAIL' },
                    {
                      onSuccess: () => {
                        send.reset();
                        notify.success(t('invited', { email: employee.email ?? '' }));
                      },
                    },
                  );
                }}
              >
                {invitation ? t('resendInvitation') : t('sendInvitation')}
              </Button>
            ) : null}
            {onboarding ? (
              <Button size="small" icon={<Link2 strokeWidth={1.75} />} onClick={() => setDialog('link')}>
                {t('copyLink')}
              </Button>
            ) : null}
            {onboarding ? (
              <Button
                size="small"
                icon={<KeyRound strokeWidth={1.75} />}
                onClick={() => setDialog('password')}
              >
                {t('newTemporaryPassword')}
              </Button>
            ) : null}
            {invitation?.status === 'PENDING' && employee.active ? (
              <Button
                size="small"
                variant="destructive"
                icon={<MailX strokeWidth={1.75} />}
                onClick={() => {
                  send.reset();
                  setDialog('revoke');
                }}
              >
                {t('revokeInvitation')}
              </Button>
            ) : null}
            {account.mfaEnabled ? (
              <Button
                size="small"
                icon={<ShieldOff strokeWidth={1.75} />}
                onClick={() => setDialog('twoStep')}
              >
                {t('resetTwoStep')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {manage ? (
        <>
          {dialog === 'roles' ? <RolesDialog employee={employee} open onOpenChange={close} /> : null}
          <ResetTwoStepDialog employee={employee} open={dialog === 'twoStep'} onOpenChange={close} />
          <ActivationLinkDialog employee={employee} open={dialog === 'link'} onOpenChange={close} />
          <ResetPasswordDialog employee={employee} open={dialog === 'password'} onOpenChange={close} />
          <ConfirmDialog
            open={dialog === 'revoke'}
            onOpenChange={close}
            tone="danger"
            icon={<MailX strokeWidth={1.75} />}
            title={t('revokeTitle')}
            confirmLabel={t('revokeConfirm')}
            confirmVariant="danger"
            pending={revoke.isPending}
            onConfirm={() =>
              revoke.mutate(employee.id, {
                onSuccess: () => {
                  notify.success(t('revoked'));
                  setDialog(undefined);
                },
                onError: () => setDialog(undefined),
              })
            }
          >
            {invitation?.sentTo ? t('revokeBody', { email: invitation.sentTo }) : t('revokeBodyLink')}
          </ConfirmDialog>
        </>
      ) : null}
    </Card>
  );
}

function Item({ label, value, detail }: { label: string; value: ReactNode; detail?: string }) {
  return (
    <li className="flex flex-col gap-2">
      <span className="fga-label text-admin-text-tertiary">{label}</span>
      <span className="fga-body-default text-text-primary">{value}</span>
      {detail ? <span className="fga-caption break-words text-admin-text-tertiary">{detail}</span> : null}
    </li>
  );
}
