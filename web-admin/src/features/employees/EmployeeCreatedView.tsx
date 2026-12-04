'use client';

import { Check, Mail, RotateCw, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { PageHeader } from '@/components/navigation/PageHeader';
import { useErrorMessage } from '@/lib/api/messages';
import { recordRoutes } from '@/lib/routes/records';
import { useDayFormat } from '../working-hours/format';
import { OneTimePassword } from './AccountDialogs';
import { type EmployeeCreated, type Invitation, useInvitationDelivery, useSendInvitation } from './api';

/**
 * After adding an employee (04 · Invitation sent): what happened and what comes next. A one-time password is
 * shown here once; leaving the page forgets it.
 */
export function EmployeeCreatedView({
  created,
  onAddAnother,
}: {
  created: EmployeeCreated;
  onAddAnother: () => void;
}) {
  const t = useTranslations('employees.created');
  const format = useFormatter();
  const day = useDayFormat();
  const errorMessage = useErrorMessage();
  const resend = useSendInvitation();
  const [sent, setInvitation] = useState<Invitation | undefined>(created.invitation);
  const delivery = useInvitationDelivery(created.employee.id, sent?.sentAt, Boolean(sent && !sent.delivered));
  // The backend's newer reading of this send (the follow-up starts afresh for each send), once there is one.
  const invitation = sent && delivery.invitation ? delivery.invitation : sent;
  const checking = Boolean(invitation && !invitation.delivered && delivery.checking);
  const { employee, oneTimePassword } = created;
  const time = (instant: string) =>
    format.dateTime(new Date(instant), { dateStyle: 'medium', timeStyle: 'short' });
  const profileLine = [
    employee.employeeNumber,
    employee.team?.name,
    employee.hiredOn ? t('starts', { date: day.medium(employee.hiredOn) }) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex flex-col gap-24">
      <PageHeader
        title={t('title', { name: employee.displayName })}
        description={invitation ? t('subtitleInvite') : t('subtitlePassword')}
        titleExtra={
          <StatusMark tone={invitation ? 'info' : 'success'} icon={invitation ? Mail : Check}>
            {invitation ? t('invited') : t('active')}
          </StatusMark>
        }
      />
      <Card>
        <ol className="flex flex-col">
          <Step done title={t('profileCreated')} detail={profileLine} at={time(employee.createdAt)} />
          {invitation ? (
            <>
              <Step
                done={invitation.delivered}
                title={
                  invitation.delivered
                    ? t('invitationSent')
                    : checking
                      ? t('invitationInProgress')
                      : t('invitationSending')
                }
                detail={t('invitationDetail', {
                  email: invitation.sentTo,
                  until: time(invitation.expiresAt),
                })}
                at={time(invitation.sentAt)}
              />
              <Step
                index={3}
                title={t('waiting')}
                detail={t('waitingDetail', { name: employee.firstName })}
              />
              <Step index={4} title={t('firstSignIn')} detail={t('firstSignInDetail')} last />
            </>
          ) : (
            <>
              <Step
                index={2}
                title={t('handOver')}
                detail={t('handOverDetail', { name: employee.firstName })}
              />
              <Step index={3} title={t('firstSignIn')} detail={t('changePasswordDetail')} last />
            </>
          )}
        </ol>
      </Card>
      {oneTimePassword ? (
        <Card title={t('passwordTitle')} description={t('passwordDescription')}>
          <OneTimePassword
            password={oneTimePassword}
            hint={t('passwordHint', { number: employee.employeeNumber })}
          />
        </Card>
      ) : null}
      {invitation && !invitation.delivered && !checking ? (
        <Banner tone="info" title={t('notDeliveredTitle')}>
          {t('notDeliveredBody')}
        </Banner>
      ) : null}
      {resend.isError ? (
        <Banner tone="danger" title={t('resendFailed')}>
          {errorMessage(resend.error)}
        </Banner>
      ) : null}
      <div className="flex flex-wrap items-center gap-8">
        {invitation ? (
          <Button
            icon={<RotateCw strokeWidth={1.75} />}
            loading={resend.isPending}
            onClick={() =>
              resend.mutate(employee.id, {
                onSuccess: (next) => {
                  setInvitation(next);
                  notify.success(t('resent', { email: next.sentTo }));
                },
              })
            }
          >
            {t('resend')}
          </Button>
        ) : null}
        <Button icon={<UserPlus strokeWidth={1.75} />} onClick={onAddAnother}>
          {t('addAnother')}
        </Button>
        <Button asChild variant="primary">
          <Link href={recordRoutes.employee(employee.id)}>{t('openProfile')}</Link>
        </Button>
      </div>
    </div>
  );
}

function Step({
  title,
  detail,
  at,
  done = false,
  index,
  last = false,
}: {
  title: string;
  detail: string;
  at?: string;
  done?: boolean;
  index?: number;
  last?: boolean;
}) {
  return (
    <li className="relative flex gap-12 pb-20 last:pb-0">
      {!last ? (
        <span aria-hidden className="absolute top-24 bottom-0 left-12 w-px bg-admin-border-default" />
      ) : null}
      <span
        aria-hidden
        className={
          done
            ? 'z-10 flex size-24 shrink-0 items-center justify-center rounded-full bg-status-success-subtle text-status-success-text'
            : 'z-10 flex size-24 shrink-0 items-center justify-center rounded-full border border-admin-border-default bg-surface-default fga-label text-admin-text-tertiary'
        }
      >
        {done ? <Check className="size-12" strokeWidth={2.5} /> : index}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-16 gap-y-2 pt-2">
        <div className="min-w-0">
          <p
            className={
              done ? 'fga-body-strong text-text-primary' : 'fga-body-strong text-admin-text-secondary'
            }
          >
            {title}
          </p>
          <p className="fga-caption text-admin-text-tertiary">{detail}</p>
        </div>
        {at ? <span className="fga-caption whitespace-nowrap text-admin-text-tertiary">{at}</span> : null}
      </div>
    </li>
  );
}
