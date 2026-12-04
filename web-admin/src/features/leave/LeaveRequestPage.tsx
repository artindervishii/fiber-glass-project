'use client';

import { Check, Info, ShieldAlert, X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { Badge, StatusBadge } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Textarea } from '@/components/form/Textarea';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { Dialog } from '@/components/overlay/Dialog';
import { LeaveGrid } from '@/features/leave-calendar/LeaveGrid';
import { neighbours } from '@/features/corrections/correctionView';
import { useFormat } from '@/features/reports/format';
import {
  DetailList,
  DetailRow,
  History,
  type HistoryEntry,
  QueueNav,
  RecordNotFound,
  RecordSkeleton,
} from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import {
  type LeaveRequest,
  useDecideLeave,
  useEmployeeBalance,
  useLeaveCalendar,
  useLeaveRequest,
  usePendingLeaveQueue,
} from './api';
import { CertificateCard } from './Certificate';
import { datesBetween, holidayIndex, LEAVE_TYPE_TONE, leaveBars, windowAround } from './leaveView';

/** Longest message to the employee the backend accepts. */
const RESPONSE_MAX = 500;

/** Leave request · Details (09): the request, the balance, who else is off, and the decision. */
export function LeaveRequestPage({ id }: { id: string }) {
  const t = useTranslations('leave');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('leave.read', 'TEAM') && !can('leave.approve')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('leave')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Detail id={id} />;
}

function Detail({ id }: { id: string }) {
  const t = useTranslations('leave');
  const tNav = useTranslations('shell.nav');
  const query = useLeaveRequest(id);
  const queue = usePendingLeaveQueue();
  const request = query.data;

  if (query.isPending) return <RecordSkeleton label={t('detail.loading')} />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('detail.notFoundTitle')}
          body={t('detail.notFoundBody')}
          backHref={'/leave' as Route}
          backLabel={t('detail.backToList')}
        />
      );
    }
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <PageBody>
          <PermissionDenied area={tNav('leave')}>{t('detail.notInScope')}</PermissionDenied>
        </PageBody>
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('detail.errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  if (!request) return null;

  const items = queue.data?.items ?? [];
  const position = neighbours(items, id);
  return (
    <DetailPage
      request={request}
      queue={{
        index: position.index,
        total: queue.data?.totalItems ?? 0,
        previous: position.previous ? (recordRoutes.leaveRequest(position.previous.id) as Route) : undefined,
        next: position.next ? (recordRoutes.leaveRequest(position.next.id) as Route) : undefined,
        nextName: position.next?.employee.displayName,
      }}
      onReload={() => query.refetch()}
    />
  );
}

interface QueueInfo {
  index: number;
  total: number;
  previous?: Route;
  next?: Route;
  nextName?: string;
}

function DetailPage({
  request,
  queue,
  onReload,
}: {
  request: LeaveRequest;
  queue: QueueInfo;
  onReload: () => Promise<unknown>;
}) {
  const t = useTranslations('leave');
  const format = useFormat();
  const can = useCan();
  const pending = request.status === 'PENDING';
  const mayDecide = pending && can('leave.approve');
  const canMedical = can('documents.medical.read');
  const sick = request.type === 'SICK';
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);

  async function reload() {
    setReloading(true);
    try {
      await onReload();
      setConflict(false);
      setDialog(null);
    } finally {
      setReloading(false);
    }
  }

  return (
    <PageBody>
      <PageHeader
        breadcrumbs={[
          { label: t('title'), href: '/leave' as Route },
          { label: request.employee.displayName },
        ]}
        title={
          <span className="flex items-center gap-12">
            <Avatar name={request.employee.displayName} size="large" />
            <span>
              {t('detail.title', {
                type: t(`type.${request.type}`),
                range: format.range(request.startDate, request.endDate),
              })}
            </span>
          </span>
        }
        titleExtra={<StatusBadge status={request.status} />}
        description={t('detail.subtitle', {
          name: request.employee.displayName,
          number: request.employee.employeeNumber,
          request: request.requestNumber,
          submitted: format.moment(request.submittedAt),
        })}
        actions={
          <QueueNav
            label={t('detail.queueLabel')}
            index={queue.index}
            total={queue.total}
            previous={queue.previous}
            next={pending || queue.index >= 0 ? queue.next : undefined}
          />
        }
      />

      {sick ? (
        canMedical && request.documents.length > 0 ? (
          <Banner tone="warning" icon={ShieldAlert} title={t('detail.sensitiveTitle')}>
            {t('detail.sensitiveBody')}
          </Banner>
        ) : !canMedical ? (
          <Banner tone="info" icon={Info} title={t('detail.restrictedTitle')}>
            {t('detail.restrictedBody')}
          </Banner>
        ) : null
      ) : null}

      <div className="grid items-start gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] desktop:gap-24">
        <div className="flex min-w-0 flex-col gap-16">
          <Card title={t('detail.requestTitle')}>
            <DetailList>
              <DetailRow label={t('detail.type')}>
                <Badge tone={LEAVE_TYPE_TONE[request.type]}>{t(`type.${request.type}`)}</Badge>
              </DetailRow>
              <DetailRow label={t('detail.dates')}>
                <span className="fga-body-strong">
                  {format.dayFull(request.startDate)}
                  {request.endDate !== request.startDate ? ` – ${format.dayFull(request.endDate)}` : ''}
                </span>
              </DetailRow>
              <DetailRow label={t('detail.workingDays')}>
                <span className="flex flex-col gap-2">
                  <span className="tabular-nums">{request.workingDays}</span>
                  {request.unpaidDays > 0 ? (
                    <span className="fga-caption text-status-warning-text">
                      {t('detail.unpaidDays', { count: request.unpaidDays })}
                    </span>
                  ) : null}
                  <span className="fga-caption text-admin-text-tertiary">{t('detail.workingDaysNote')}</span>
                </span>
              </DetailRow>
              <DetailRow label={t('detail.note')}>
                {request.note ? (
                  <span>“{request.note}”</span>
                ) : (
                  <span className="text-admin-text-tertiary">{t('detail.noNote')}</span>
                )}
              </DetailRow>
              {!sick ? (
                <DetailRow label={t('detail.documents')}>
                  <span className="text-admin-text-tertiary">{t('detail.noDocuments')}</span>
                </DetailRow>
              ) : null}
            </DetailList>
          </Card>

          {sick ? <CertificateCard request={request} canOpen={canMedical} /> : null}
          {can('leave.read', 'TEAM') ? <AvailabilityCard request={request} /> : null}
        </div>

        <div className="flex min-w-0 flex-col gap-16">
          {mayDecide ? (
            <Card title={t('detail.decisionTitle')}>
              <div className="flex flex-col gap-12">
                <Field
                  label={t('detail.message')}
                  optional
                  hint={t('detail.messageHint', { count: message.length, max: RESPONSE_MAX })}
                >
                  <Textarea
                    value={message}
                    maxLength={RESPONSE_MAX}
                    onChange={(event) => setMessage(event.target.value)}
                    rows={3}
                  />
                </Field>
                <Button variant="primary" fullWidth onClick={() => setDialog('approve')}>
                  <Check aria-hidden strokeWidth={1.75} />
                  {sick ? t('detail.confirmSick') : t('detail.approve')}
                </Button>
                <Button variant="destructive" fullWidth onClick={() => setDialog('reject')}>
                  <X aria-hidden strokeWidth={1.75} />
                  {t('detail.reject')}
                </Button>
              </div>
            </Card>
          ) : (
            <DecisionOutcome request={request} queue={queue} />
          )}
          <BalanceCard request={request} />
          <HistoryCard request={request} />
        </div>
      </div>

      {mayDecide ? (
        <>
          <ApproveDialog
            open={dialog === 'approve'}
            onOpenChange={(open) => setDialog(open ? 'approve' : null)}
            request={request}
            message={message}
            onMessageChange={setMessage}
            onConflict={() => setConflict(true)}
          />
          <RejectDialog
            open={dialog === 'reject'}
            onOpenChange={(open) => setDialog(open ? 'reject' : null)}
            request={request}
            message={message}
            onMessageChange={setMessage}
            onConflict={() => setConflict(true)}
          />
        </>
      ) : null}
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        onReload={() => void reload()}
        reloading={reloading}
        title={t('detail.conflictTitle')}
        description={t('detail.conflictBody')}
        reloadLabel={t('detail.reloadRequest')}
      />
    </PageBody>
  );
}

/** The request's team around its dates: who else is off, as the leave calendar has it. */
function AvailabilityCard({ request }: { request: LeaveRequest }) {
  const t = useTranslations('leave.availability');
  const tType = useTranslations('leave.type');
  const format = useFormat();
  const timeZone = useTimeZone() ?? 'UTC';
  const period = windowAround(request.startDate, request.endDate);
  const self = useLeaveCalendar({
    ...period,
    search: request.employee.employeeNumber,
    page: 0,
    size: 5,
  });
  const entry = self.data?.items.find((item) => item.employee.id === request.employee.id);
  const team = entry?.team;
  const crew = useLeaveCalendar({ ...period, teamId: team?.id, page: 0, size: 100 }, Boolean(team));

  const calendar = team ? crew : self;
  const entries = team ? (crew.data?.items ?? []) : entry ? [entry] : [];
  const dates = datesBetween(period.from, period.to);
  const others = entries
    .filter((item) => item.employee.id !== request.employee.id)
    .flatMap((item) => leaveBars(item.days).map((bar) => ({ employee: item.employee, bar })));

  const title = team
    ? t('titleTeam', { team: team.name, range: format.range(period.from, period.to) })
    : t('title', { range: format.range(period.from, period.to) });

  if (calendar.isError) {
    return (
      <Card title={t('titleShort')}>
        <ErrorState
          error={calendar.error}
          title={t('failed')}
          onRetry={() => void calendar.refetch()}
          retrying={calendar.isRefetching}
        />
      </Card>
    );
  }
  if (self.isPending || (team && crew.isPending)) {
    return (
      <Card title={t('titleShort')}>
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-8">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      </Card>
    );
  }
  return (
    <Card title={title} description={team ? undefined : t('noTeam')} flush>
      <LeaveGrid
        label={title}
        dates={dates}
        groups={[{ key: team?.id ?? 'none', team, entries }]}
        showGroupHeaders={false}
        holidays={holidayIndex(calendar.data)}
        today={todayIn(timeZone)}
        showPending
        density="month"
        highlight={request.id}
      />
      <div className="flex flex-col gap-8 border-t border-admin-border-default px-16 py-12">
        <p className="fga-label text-admin-text-tertiary">{t('othersTitle')}</p>
        {others.length === 0 ? (
          <p className="fga-body-default text-admin-text-secondary">{t('nobodyElse')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-admin-border-default">
            {others.map(({ employee, bar }) => (
              <li key={bar.leaveRequestId} className="flex items-center justify-between gap-12 py-8">
                <span className="flex min-w-0 items-center gap-8">
                  <Avatar name={employee.displayName} size="small" />
                  <span className="flex min-w-0 flex-col">
                    <Link
                      href={recordRoutes.leaveRequest(bar.leaveRequestId) as Route}
                      className="truncate rounded-cell fga-body-strong text-text-primary outline-none hover:underline focus-visible:shadow-focus-ring"
                    >
                      {employee.displayName}
                    </Link>
                    <span className="truncate fga-caption text-admin-text-tertiary">
                      {t('otherLine', { type: tType(bar.type), range: format.range(bar.from, bar.to) })}
                    </span>
                  </span>
                </span>
                <StatusBadge status={bar.status} />
              </li>
            ))}
          </ul>
        )}
        <p className="fga-caption text-admin-text-tertiary">{t('legend')}</p>
      </div>
    </Card>
  );
}

function BalanceCard({ request }: { request: LeaveRequest }) {
  const t = useTranslations('leave.balance');
  const format = useFormat();
  const can = useCan();
  const year = Number(request.startDate.slice(0, 4));
  const balance = useEmployeeBalance(request.employee.id, year, can('leave.read', 'TEAM'));
  const annual = request.type === 'ANNUAL';
  const title = t('title', { year });

  if (!can('leave.read', 'TEAM')) return null;
  if (balance.isPending) {
    return (
      <Card title={title}>
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-8">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      </Card>
    );
  }
  if (balance.isError) {
    return (
      <Card title={title}>
        <ErrorState
          error={balance.error}
          title={t('failed')}
          onRetry={() => void balance.refetch()}
          retrying={balance.isRefetching}
        />
      </Card>
    );
  }
  const value = balance.data;
  return (
    <Card title={title}>
      <div className="flex flex-col gap-12">
        <dl className="flex flex-col gap-8">
          <BalanceLine label={t('entitlement')} value={format.days(value.entitlementDays)} />
          {value.carriedOverDays > 0 ? (
            <BalanceLine
              label={t('carriedOver')}
              value={format.days(value.carriedOverDays)}
              hint={
                value.carryOverExpiresOn
                  ? t('expires', { date: format.date(value.carryOverExpiresOn) })
                  : undefined
              }
            />
          ) : null}
          {value.adjustmentDays !== 0 ? (
            <BalanceLine label={t('adjustments')} value={format.signedDays(value.adjustmentDays)} />
          ) : null}
          <BalanceLine label={t('used')} value={format.days(value.usedDays)} />
          <BalanceLine label={t('planned')} value={format.days(value.approvedUpcomingDays)} />
          <BalanceLine label={t('pending')} value={format.days(value.pendingDays)} />
          <div className="border-t border-admin-border-default pt-8">
            <BalanceLine
              strong
              label={annual && request.status === 'PENDING' ? t('remainingAfter') : t('remaining')}
              value={format.days(value.remainingDays)}
              danger={value.remainingDays < 0}
            />
          </div>
        </dl>
        <p className="fga-caption text-admin-text-tertiary">
          {annual
            ? request.status === 'PENDING'
              ? t('notePending')
              : t('noteAnnual')
            : request.type === 'SICK'
              ? t('noteSick')
              : t('noteOther')}
        </p>
      </div>
    </Card>
  );
}

function BalanceLine({
  label,
  value,
  hint,
  strong = false,
  danger = false,
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-12">
      <dt
        className={cn(
          'flex flex-col',
          strong ? 'fga-body-strong text-text-primary' : 'fga-body-default text-admin-text-secondary',
        )}
      >
        {label}
        {hint ? <span className="fga-caption text-admin-text-tertiary">{hint}</span> : null}
      </dt>
      <dd
        className={cn(
          'shrink-0 whitespace-nowrap tabular-nums',
          strong ? 'fga-body-strong' : 'fga-body-default',
          danger ? 'text-status-danger-text' : 'text-text-primary',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function HistoryCard({ request }: { request: LeaveRequest }) {
  const t = useTranslations('leave.history');
  const format = useFormat();
  const entries: HistoryEntry[] = [];
  if (request.decidedAt) {
    entries.push({
      key: 'decided',
      current: true,
      title: t(request.status),
      meta: [request.decidedByName, format.moment(request.decidedAt)].filter(Boolean).join(' · '),
      quote: request.response,
    });
  } else if (request.status === 'PENDING' && request.reviewerName) {
    entries.push({
      key: 'waiting',
      current: true,
      title: t('waiting'),
      meta: [request.reviewerName, request.reviewerJobTitle].filter(Boolean).join(' · '),
    });
  } else if (request.status === 'CANCELLED') {
    entries.push({ key: 'cancelled', current: true, title: t('CANCELLED') });
  }
  entries.push({
    key: 'submitted',
    current: entries.length === 0,
    title: t('submitted'),
    meta: `${request.employee.displayName} · ${format.moment(request.submittedAt)}`,
  });
  return (
    <Card title={t('title')}>
      <History entries={entries} label={t('title')} />
    </Card>
  );
}

function DecisionOutcome({ request, queue }: { request: LeaveRequest; queue: QueueInfo }) {
  const t = useTranslations('leave');
  const format = useFormat();
  const can = useCan();
  if (request.status === 'PENDING') {
    return (
      <Card title={t('detail.decisionTitle')}>
        <p className="fga-body-default text-admin-text-tertiary">{t('detail.readOnly')}</p>
      </Card>
    );
  }
  const decided = request.status === 'APPROVED' || request.status === 'REJECTED';
  return (
    <Card title={t('detail.decisionTitle')}>
      <div className="flex flex-col gap-12">
        <Banner
          tone={request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'danger' : 'info'}
          title={
            decided && request.decidedByName
              ? t(`outcome.${request.status}By`, { name: request.decidedByName })
              : t(`outcome.${request.status}`)
          }
        >
          {request.decidedAt ? format.moment(request.decidedAt) : null}
        </Banner>
        {request.response ? (
          <DetailList>
            <DetailRow label={t('outcome.message')}>“{request.response}”</DetailRow>
          </DetailList>
        ) : null}
        {decided ? <p className="fga-caption text-admin-text-tertiary">{t('outcome.notified')}</p> : null}
        {request.status === 'APPROVED' && request.cancellable && request.cancellableUntil ? (
          <p className="fga-caption text-admin-text-tertiary">
            {t('outcome.cancellableUntil', { date: format.day(request.cancellableUntil) })}
          </p>
        ) : null}
        {queue.next && can('leave.approve') ? (
          <Button asChild>
            <Link href={queue.next}>
              {queue.nextName ? t('outcome.nextNamed', { name: queue.nextName }) : t('outcome.next')}
            </Link>
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function isStale(failure: unknown) {
  return failure instanceof ApiError && (failure.isConflict || failure.code === 'CONFLICT');
}

function ApproveDialog({
  open,
  onOpenChange,
  request,
  message,
  onMessageChange,
  onConflict,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: LeaveRequest;
  message: string;
  onMessageChange: (message: string) => void;
  onConflict: () => void;
}) {
  const t = useTranslations('leave');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const { approve } = useDecideLeave(request.id);
  const [error, setError] = useState<unknown>();
  const year = Number(request.startDate.slice(0, 4));
  const balance = useEmployeeBalance(request.employee.id, year, open && request.type === 'ANNUAL');
  const sick = request.type === 'SICK';

  function submit() {
    setError(undefined);
    approve.mutate(message.trim() || undefined, {
      onSuccess: () => {
        onOpenChange(false);
        onMessageChange('');
        notify.success(t('toast.approved', { name: request.employee.displayName }));
      },
      onError: (failure) => {
        if (isStale(failure)) {
          onOpenChange(false);
          onConflict();
        } else setError(failure);
      },
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      busy={approve.isPending}
      icon={<Check strokeWidth={1.75} />}
      tone="success"
      title={sick ? t('approveDialog.titleSick') : t('approveDialog.title')}
      subtitle={`${request.employee.displayName} · ${request.requestNumber}`}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={approve.isPending}>
            {t('approveDialog.cancel')}
          </Button>
          <Button variant="primary" onClick={submit} loading={approve.isPending}>
            {sick ? t('detail.confirmSick') : t('detail.approve')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-16">
        {error ? (
          <Banner tone="danger" title={t('approveDialog.failed')}>
            {errorMessage(error)}
          </Banner>
        ) : null}
        <DetailList>
          <DetailRow label={t('detail.type')}>{t(`type.${request.type}`)}</DetailRow>
          <DetailRow label={t('detail.dates')}>{format.range(request.startDate, request.endDate)}</DetailRow>
          <DetailRow label={t('detail.workingDays')}>
            <span className="tabular-nums">{request.workingDays}</span>
          </DetailRow>
          {request.type === 'ANNUAL' && balance.data ? (
            <DetailRow label={t('balance.remainingAfter')}>
              <span
                className={cn(
                  'fga-body-strong tabular-nums',
                  balance.data.remainingDays < 0 && 'text-status-danger-text',
                )}
              >
                {format.days(balance.data.remainingDays)}
              </span>
            </DetailRow>
          ) : null}
        </DetailList>
        <Field
          label={t('detail.message')}
          optional
          hint={t('detail.messageHint', { count: message.length, max: RESPONSE_MAX })}
        >
          <Textarea
            value={message}
            maxLength={RESPONSE_MAX}
            onChange={(event) => onMessageChange(event.target.value)}
            rows={2}
          />
        </Field>
        <p className="fga-caption text-admin-text-tertiary">
          {t('approveDialog.notice', { name: request.employee.displayName })}
        </p>
      </div>
    </Dialog>
  );
}

function RejectDialog({
  open,
  onOpenChange,
  request,
  message,
  onMessageChange,
  onConflict,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: LeaveRequest;
  message: string;
  onMessageChange: (message: string) => void;
  onConflict: () => void;
}) {
  const t = useTranslations('leave');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const { reject } = useDecideLeave(request.id);
  const [error, setError] = useState<unknown>();
  const [missing, setMissing] = useState(false);

  function submit() {
    setError(undefined);
    const response = message.trim();
    if (!response) {
      setMissing(true);
      return;
    }
    reject.mutate(response, {
      onSuccess: () => {
        onOpenChange(false);
        onMessageChange('');
        notify.success(t('toast.rejected'));
      },
      onError: (failure) => {
        if (isStale(failure)) {
          onOpenChange(false);
          onConflict();
        } else setError(failure);
      },
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setMissing(false);
        onOpenChange(next);
      }}
      busy={reject.isPending}
      icon={<X strokeWidth={1.75} />}
      tone="danger"
      title={t('rejectDialog.title')}
      subtitle={`${request.employee.displayName} · ${format.range(request.startDate, request.endDate)}`}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={reject.isPending}>
            {t('approveDialog.cancel')}
          </Button>
          <Button variant="danger" onClick={submit} loading={reject.isPending}>
            {t('rejectDialog.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-16">
        {error ? (
          <Banner tone="danger" title={t('rejectDialog.failed')}>
            {errorMessage(error)}
          </Banner>
        ) : null}
        <Field
          label={t('rejectDialog.message')}
          required
          error={missing && !message.trim() ? t('rejectDialog.messageRequired') : undefined}
          hint={t('detail.messageHint', { count: message.length, max: RESPONSE_MAX })}
        >
          <Textarea
            value={message}
            maxLength={RESPONSE_MAX}
            onChange={(event) => onMessageChange(event.target.value)}
            rows={4}
            autoFocus
          />
        </Field>
        <p className="fga-caption text-admin-text-tertiary">{t('rejectDialog.notice')}</p>
      </div>
    </Dialog>
  );
}
