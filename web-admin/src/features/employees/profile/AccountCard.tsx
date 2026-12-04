'use client';

import { Mail, MailX, ShieldCheck, ShieldOff, UserCog } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { type StatusTone, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { ResetTwoStepDialog } from '../AccountDialogs';
import { type Employee, type Invitation, useRevokeInvitation, useSendInvitation } from '../api';
import { useRoleName } from '../useEmployeeText';
import { RolesDialog } from './RolesDialog';

const INVITATION_TONE: Record<Invitation['status'], StatusTone> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  EXPIRED: 'warning',
  REVOKED: 'neutral',
};

/**
 * Account access: how the employee signs in, the invitation, two-step sign-in and roles, with the actions an
 * administrator may take. Device sessions are not listed: the backend keeps them per account, not per employee
 * view.
 */
export function AccountCard({ employee }: { employee: Employee }) {
  const t = useTranslations('employees.account');
  const format = useFormatter();
  const can = useCan();
  const roleName = useRoleName();
  const errorMessage = useErrorMessage();
  const send = useSendInvitation();
  const revoke = useRevokeInvitation();
  const [dialog, setDialog] = useState<'roles' | 'twoStep' | 'revoke'>();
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
  const neverSignedIn = !account.lastLoginAt;
  const canInvite = manage && employee.active && neverSignedIn && Boolean(employee.email);

  return (
    <Card title={t('title')}>
      <div className="flex flex-col gap-16">
        <ul className="flex flex-col gap-12">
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
                <StatusMark tone={INVITATION_TONE[invitation.status]}>
                  {t(`invitationStatus.${invitation.status}`)}
                </StatusMark>
              }
              detail={
                invitation.status === 'ACCEPTED' && invitation.acceptedAt
                  ? t('acceptedAt', { time: time(invitation.acceptedAt) })
                  : t('sentTo', { email: invitation.sentTo, time: time(invitation.sentAt) })
              }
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
          {account.mustChangePassword ? <Item label={t('password')} value={t('mustChangePassword')} /> : null}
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
        {send.isError || revoke.isError ? (
          <Banner tone="danger" title={send.isError ? t('inviteFailed') : t('revokeFailed')}>
            {errorMessage(send.error ?? revoke.error)}
          </Banner>
        ) : null}
        {manage ? (
          <div className="flex flex-wrap gap-8 border-t border-admin-border-default pt-16">
            <Button size="small" icon={<UserCog strokeWidth={1.75} />} onClick={() => setDialog('roles')}>
              {t('changeRoles')}
            </Button>
            {canInvite ? (
              <Button
                size="small"
                icon={<Mail strokeWidth={1.75} />}
                loading={send.isPending}
                onClick={() =>
                  send.mutate(employee.id, {
                    onSuccess: (next) => notify.success(t('invited', { email: next.sentTo })),
                  })
                }
              >
                {invitation ? t('resendInvitation') : t('sendInvitation')}
              </Button>
            ) : null}
            {invitation?.status === 'PENDING' ? (
              <Button
                size="small"
                variant="destructive"
                icon={<MailX strokeWidth={1.75} />}
                onClick={() => setDialog('revoke')}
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
            {t('revokeBody', { email: invitation?.sentTo ?? '' })}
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
