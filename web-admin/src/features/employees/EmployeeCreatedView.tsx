'use client';

import { Check, Link2, RotateCw, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { notify } from '@/components/feedback/Toaster';
import { PageHeader } from '@/components/navigation/PageHeader';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { recordRoutes } from '@/lib/routes/records';
import { useDayFormat } from '../working-hours/format';
import { ActivationLinkDialog, OneTimePassword } from './AccountDialogs';
import { deliveryFailed, SetupStateMark } from './AccountSetup';
import { type EmployeeCreated, type Invitation, useEmployee, useSendInvitation } from './api';

/** The newer of two readings of the employee's activation link (a resend or a copied link replaces it). */
function latest(a: Invitation | undefined, b: Invitation | undefined): Invitation | undefined {
  if (!a || !b) return a ?? b;
  return new Date(b.sentAt).getTime() >= new Date(a.sentAt).getTime() ? b : a;
}

/**
 * After adding an employee (04 · Invitation sent): what happened and what comes next. The welcome email's
 * delivery is followed live (sending, sent, couldn't send); "Copy activation link" is the drawn second action. A
 * generated temporary password is shown here once; leaving the page forgets it.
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
  const live = useEmployee(created.employee.id);
  const [sent, setSent] = useState<Invitation | undefined>(created.invitation);
  const [linkOpen, setLinkOpen] = useState(false);
  const employee = live.data ?? created.employee;
  const invitation = sent ? latest(sent, live.data?.account?.invitation) : undefined;
  const { oneTimePassword, temporaryPasswordExpiresAt } = created;
  const setupState = employee.account?.setupState;
  const time = (instant: string) =>
    format.dateTime(new Date(instant), { dateStyle: 'medium', timeStyle: 'short' });
  const profileLine = [
    employee.employeeNumber,
    employee.team?.name,
    employee.hiredOn ? t('starts', { date: day.medium(employee.hiredOn) }) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  const delivery = invitation?.deliveryStatus;
  const subtitle = invitation
    ? deliveryFailed(delivery)
      ? t('subtitleNotDelivered')
      : delivery === 'MANUAL'
        ? t('subtitleLink', { name: employee.firstName })
        : delivery === 'SENT'
          ? t('subtitleSent')
          : t('subtitleInvite')
    : oneTimePassword
      ? t('subtitlePassword')
      : t('subtitleOwnPassword');

  return (
    <div className="flex flex-col gap-24">
      <PageHeader
        title={t('title', { name: employee.displayName })}
        description={subtitle}
        titleExtra={setupState ? <SetupStateMark state={setupState} /> : null}
      />
      <Card>
        <ol className="flex flex-col">
          <Step done title={t('profileCreated')} detail={profileLine} at={time(employee.createdAt)} />
          {invitation ? (
            <>
              <Step
                done={delivery === 'SENT' || delivery === 'MANUAL'}
                index={2}
                title={t(`delivery.${invitation.deliveryStatus}`)}
                detail={
                  invitation.sentTo
                    ? t('invitationDetail', { email: invitation.sentTo, until: time(invitation.expiresAt) })
                    : t('linkDetail', { until: time(invitation.expiresAt) })
                }
                at={time(invitation.deliveryUpdatedAt ?? invitation.sentAt)}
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
                detail={
                  temporaryPasswordExpiresAt
                    ? t('handOverDetail', {
                        name: employee.firstName,
                        until: time(temporaryPasswordExpiresAt),
                      })
                    : t('handOverDetailNoExpiry', { name: employee.firstName })
                }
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
      {invitation && deliveryFailed(delivery) ? (
        <Banner
          tone={delivery === 'FAILED' ? 'danger' : 'warning'}
          title={delivery === 'FAILED' ? t('failedTitle') : t('notSentTitle')}
        >
          {delivery === 'FAILED' ? t('failedBody') : t('notSentBody')}
        </Banner>
      ) : null}
      {resend.isError ? (
        <Banner tone="danger" title={t('resendFailed')}>
          {resend.error instanceof ApiError && resend.error.code === 'RATE_LIMITED'
            ? t('rateLimited')
            : errorMessage(resend.error)}
        </Banner>
      ) : null}
      <div className="flex flex-wrap items-center gap-8">
        {invitation && employee.email ? (
          <Button
            icon={<RotateCw strokeWidth={1.75} />}
            loading={resend.isPending}
            onClick={() =>
              resend.mutate(
                { employeeId: employee.id, delivery: 'EMAIL' },
                {
                  onSuccess: (next) => {
                    setSent(next);
                    notify.success(t('resent', { email: next.sentTo ?? employee.email ?? '' }));
                  },
                },
              )
            }
          >
            {t('resend')}
          </Button>
        ) : null}
        {invitation ? (
          <Button icon={<Link2 strokeWidth={1.75} />} onClick={() => setLinkOpen(true)}>
            {t('copyLink')}
          </Button>
        ) : null}
        <span className="hidden flex-1 tablet:block" />
        <Button variant="ghost" icon={<UserPlus strokeWidth={1.75} />} onClick={onAddAnother}>
          {t('addAnother')}
        </Button>
        <Button asChild variant="primary">
          <Link href={recordRoutes.employee(employee.id)}>{t('openProfile')}</Link>
        </Button>
      </div>
      {invitation ? (
        <ActivationLinkDialog
          employee={employee}
          open={linkOpen}
          onOpenChange={(open) => {
            setLinkOpen(open);
            // A copied link replaces the emailed one; read the employee again to show it.
            if (!open) void live.refetch();
          }}
        />
      ) : null}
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
