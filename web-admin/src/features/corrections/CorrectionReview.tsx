'use client';

import { Check, MapPin, Users, X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { Kbd } from '@/components/data/Kbd';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { ErrorState } from '@/components/feedback/States';
import { Badge, StatusBadge, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Textarea } from '@/components/form/Textarea';
import { Dialog } from '@/components/overlay/Dialog';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { ChangeCell, EmptyValue } from '@/components/table/cells';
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
  type Correction,
  type TimesheetDay,
  useCorrection,
  useDecideCorrection,
  useEmployeeCorrections,
  useEmployeeDay,
  usePendingQueue,
} from './api';
import { type ComparisonRow, comparisonRows, neighbours, timeline } from './correctionView';
import { useCorrectionText } from './useCorrectionText';

/** Longest message to the employee the backend accepts. */
export const RESPONSE_MAX = 500;

/** Time correction · Review (08): recorded and requested values side by side, context, and the decision. */
export function CorrectionReview({ id }: { id: string }) {
  const t = useTranslations('corrections');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('corrections.read', 'TEAM') && !can('corrections.approve')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('corrections')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Review id={id} />;
}

function Review({ id }: { id: string }) {
  const t = useTranslations('corrections');
  const can = useCan();
  const query = useCorrection(id);
  const queue = usePendingQueue();
  const correction = query.data;
  const canSeeDay = can('timesheets.read', 'TEAM');
  const day = useEmployeeDay(correction?.employee.id, correction?.date, canSeeDay);

  if (query.isPending) return <RecordSkeleton label={t('review.loading')} />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('review.notFoundTitle')}
          body={t('review.notFoundBody')}
          backHref={'/time-corrections' as Route}
          backLabel={t('review.backToInbox')}
        />
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('review.errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  if (!correction) return null;

  const items = queue.data?.items ?? [];
  const position = neighbours(items, id);
  const zone = day.data?.timeZone;
  return (
    <ReviewPage
      correction={correction}
      day={day.data}
      dayState={canSeeDay ? day.status : 'hidden'}
      zone={zone}
      queue={{
        index: position.index,
        total: queue.data?.totalItems ?? 0,
        previous: position.previous ? recordRoutes.timeCorrection(position.previous.id) : undefined,
        next: position.next ? recordRoutes.timeCorrection(position.next.id) : undefined,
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

function ReviewPage({
  correction,
  day,
  dayState,
  zone,
  queue,
  onReload,
}: {
  correction: Correction;
  day: TimesheetDay | undefined;
  dayState: 'pending' | 'error' | 'success' | 'hidden';
  zone: string | undefined;
  queue: QueueInfo;
  onReload: () => Promise<unknown>;
}) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const viewerZone = useTimeZone() ?? 'UTC';
  const can = useCan();
  const text = useCorrectionText();
  const pending = correction.status === 'PENDING';
  const mayDecide = pending && can('corrections.approve');
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);

  // A and R open the decision dialogs while nothing else has the keyboard.
  useEffect(() => {
    if (!mayDecide || dialog) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')
      )
        return;
      const key = event.key.toLowerCase();
      if (key === 'a') {
        event.preventDefault();
        setDialog('approve');
      } else if (key === 'r') {
        event.preventDefault();
        setDialog('reject');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, mayDecide]);

  const employeeZone = zone ?? viewerZone;
  const rows = comparisonRows(correction);
  const value = (row: ComparisonRow, side: 'recorded' | 'requested') => {
    const raw = row[side];
    if (raw === undefined) return undefined;
    return typeof raw === 'number' ? format.duration(raw) : format.time(raw, employeeZone);
  };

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
          { label: t('title'), href: '/time-corrections' as Route },
          { label: correction.employee.displayName },
        ]}
        title={
          <span className="flex items-center gap-12">
            <Avatar name={correction.employee.displayName} size="large" />
            <span>{t('review.title', { day: format.dayFull(correction.date) })}</span>
          </span>
        }
        titleExtra={<StatusBadge status={correction.status} />}
        description={t('review.subtitle', {
          name: correction.employee.displayName,
          number: correction.employee.employeeNumber,
          submitted: format.moment(correction.submittedAt),
        })}
        actions={
          <QueueNav
            label={t('review.queueLabel')}
            index={queue.index}
            total={queue.total}
            previous={queue.previous}
            next={pending || queue.index >= 0 ? queue.next : undefined}
          />
        }
      />

      <div className="grid items-start gap-16 laptop:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] desktop:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] desktop:gap-24">
        <div className="flex min-w-0 flex-col gap-16">
          <Card
            title={t('review.changeTitle')}
            description={text.type(correction.type)}
            actions={
              correction.status === 'APPROVED' ? (
                <Badge tone="success" icon={Check}>
                  {t('review.applied')}
                </Badge>
              ) : undefined
            }
            flush
          >
            <ComparisonTable rows={rows} value={value} />
            <TimelineBars correction={correction} zone={employeeZone} />
            {zone && zone !== viewerZone ? (
              <p className="border-t border-admin-border-default px-16 py-8 fga-caption text-admin-text-tertiary">
                {t('review.zoneNote', { zone })}
              </p>
            ) : null}
          </Card>

          <Card title={t('review.reasonTitle')}>
            <div className="flex gap-12">
              <Avatar name={correction.employee.displayName} />
              <div className="flex min-w-0 flex-col gap-4">
                <p className="fga-body-strong text-text-primary">{text.reason(correction.reasonCode)}</p>
                {correction.note ? (
                  <p className="fga-body-default text-admin-text-secondary">“{correction.note}”</p>
                ) : (
                  <p className="fga-body-default text-admin-text-tertiary">{t('review.noNote')}</p>
                )}
              </div>
            </div>
          </Card>

          <DayContext day={day} state={dayState} zone={employeeZone} />
        </div>

        <div className="flex min-w-0 flex-col gap-16">
          {mayDecide ? (
            <Card title={t('review.decisionTitle')}>
              <div className="flex flex-col gap-12">
                <Field
                  label={t('review.message')}
                  optional
                  hint={t('review.messageHint', { count: message.length, max: RESPONSE_MAX })}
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
                  {t('review.approve')}
                </Button>
                <Button variant="destructive" fullWidth onClick={() => setDialog('reject')}>
                  <X aria-hidden strokeWidth={1.75} />
                  {t('review.reject')}
                </Button>
                <p className="hidden items-center gap-6 fga-caption text-admin-text-tertiary laptop:flex">
                  {t.rich('review.shortcuts', {
                    approve: () => <Kbd>A</Kbd>,
                    reject: () => <Kbd>R</Kbd>,
                  })}
                </p>
              </div>
            </Card>
          ) : (
            <DecisionOutcome correction={correction} queue={queue} />
          )}

          <EffectCard correction={correction} day={day} dayState={dayState} />
          <HistoryCard correction={correction} />
        </div>
      </div>

      {mayDecide ? (
        <>
          <ApproveDialog
            open={dialog === 'approve'}
            onOpenChange={(open) => setDialog(open ? 'approve' : null)}
            correction={correction}
            rows={rows}
            value={value}
            message={message}
            onMessageChange={setMessage}
            onConflict={() => setConflict(true)}
          />
          <RejectDialog
            open={dialog === 'reject'}
            onOpenChange={(open) => setDialog(open ? 'reject' : null)}
            correction={correction}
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
        title={t('review.conflictTitle')}
        description={t('review.conflictBody')}
        reloadLabel={t('review.reloadRequest')}
      />
    </PageBody>
  );
}

function ComparisonTable({
  rows,
  value,
}: {
  rows: readonly ComparisonRow[];
  value: (row: ComparisonRow, side: 'recorded' | 'requested') => string | undefined;
}) {
  const t = useTranslations('corrections');
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse" aria-label={t('review.changeTitle')}>
        <thead className="bg-admin-surface-subtle">
          <tr className="h-table-row-compact border-b border-admin-border-default">
            <th scope="col" className="px-16 text-left fga-label text-admin-text-tertiary">
              <span className="sr-only">{t('review.valueColumn')}</span>
            </th>
            <th scope="col" className="px-12 py-8 text-left fga-label text-admin-text-tertiary">
              {t('review.recordedColumn')}
            </th>
            <th scope="col" className="px-12 py-8 text-left fga-label text-admin-text-tertiary">
              {t('review.requestedColumn')}
            </th>
            <th scope="col" className="px-16 text-right fga-label text-admin-text-tertiary">
              <span className="sr-only">{t('review.changeColumn')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const recorded = value(row, 'recorded');
            const requested = value(row, 'requested');
            return (
              <tr
                key={row.field}
                className={cn(
                  'h-table-row border-b border-admin-border-default last:border-b-0',
                  row.changed && 'bg-accent-subtle',
                )}
              >
                <th
                  scope="row"
                  className="px-16 text-left fga-body-default font-normal text-admin-text-secondary"
                >
                  {t(`field.${row.field}`)}
                </th>
                <td className="px-12 fga-body-default text-admin-text-secondary tabular-nums">
                  {recorded ?? <span className="text-admin-text-tertiary">{t('noEntry')}</span>}
                </td>
                <td className="px-12 tabular-nums">
                  {row.changed ? (
                    <span className="fga-body-strong text-text-primary">{requested}</span>
                  ) : (
                    <span className="fga-body-default text-admin-text-secondary">
                      {recorded ?? <EmptyValue label={t('noEntry')} />}
                    </span>
                  )}
                </td>
                <td className="px-16 text-right whitespace-nowrap">
                  {row.changed ? (
                    <StatusMark tone="info" className="fga-label">
                      <span className="sr-only tablet:not-sr-only">{t('review.changed')}</span>
                    </StatusMark>
                  ) : (
                    <span className="sr-only fga-caption text-admin-text-tertiary tablet:not-sr-only">
                      {t('noChange')}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TimelineBars({ correction, zone }: { correction: Correction; zone: string }) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const bars = timeline(correction);
  if (!bars || (!bars.recorded && !bars.requested)) return null;
  const row = (label: string, span: typeof bars.recorded, strong: boolean) => (
    <div className="grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)] items-center gap-12">
      <span className="truncate fga-caption text-admin-text-tertiary">{label}</span>
      <span className="relative h-12 rounded-cell bg-surface-sunken">
        {span ? (
          <span
            className={cn(
              'absolute inset-y-0 rounded-cell',
              strong ? 'bg-action-primary' : 'bg-admin-border-strong',
            )}
            style={{ left: `${span.left}%`, width: `${span.width}%` }}
          />
        ) : null}
      </span>
    </div>
  );
  return (
    <div
      aria-hidden
      className="hidden flex-col gap-8 border-t border-admin-border-default px-16 pt-12 pb-16 tablet:flex"
    >
      {row(t('review.recordedBar'), bars.recorded, false)}
      {row(t('review.requestedBar'), bars.requested, true)}
      <div className="grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)] gap-12">
        <span />
        <span className="flex justify-between fga-caption text-admin-text-tertiary tabular-nums">
          {bars.ticks.map((tick) => (
            <span key={tick}>{format.time(tick, zone)}</span>
          ))}
        </span>
      </div>
    </div>
  );
}

function DayContext({
  day,
  state,
  zone,
}: {
  day: TimesheetDay | undefined;
  state: 'pending' | 'error' | 'success' | 'hidden';
  zone: string;
}) {
  const t = useTranslations('corrections');
  const format = useFormat();
  if (state === 'hidden') return null;
  if (state === 'pending') {
    return (
      <Card title={t('context.title')}>
        <p role="status" className="fga-body-default text-admin-text-tertiary">
          {t('context.loading')}
        </p>
      </Card>
    );
  }
  if (state === 'error' || !day) {
    return (
      <Card title={t('context.title')}>
        <p className="fga-body-default text-admin-text-tertiary">{t('context.unavailable')}</p>
      </Card>
    );
  }
  const items: { key: string; icon: ReactNode; title: string; body: ReactNode }[] = [];
  for (const session of day.sessions) {
    const span = `${format.time(session.startedAt, zone)} – ${session.endedAt ? format.time(session.endedAt, zone) : t('context.open')}`;
    const flags = session.flags.map((flag) => t(`flag.${flag}`)).join(' · ');
    items.push({
      key: `session-${session.id}`,
      icon: <MapPin strokeWidth={1.75} />,
      title: session.jobSite ? t('context.sessionAt', { site: session.jobSite.name }) : t('context.session'),
      body: (
        <>
          <span className="tabular-nums">{span}</span>
          {session.breakMinutes > 0
            ? ` · ${t('breakShort', { value: format.duration(session.breakMinutes) })}`
            : ''}
          {flags ? ` · ${flags}` : ''}
          {session.stopLocation ? (
            <>
              <br />
              {t('context.stopLocation', {
                location:
                  session.stopLocation.status === 'CAPTURED'
                    ? [
                        session.stopLocation.address,
                        session.stopLocation.accuracyMeters !== undefined
                          ? t('context.accuracy', { meters: Math.round(session.stopLocation.accuracyMeters) })
                          : undefined,
                      ]
                        .filter(Boolean)
                        .join(' · ') || t('context.captured')
                    : t(`location.${session.stopLocation.status}`),
              })}
            </>
          ) : null}
        </>
      ),
    });
  }
  if (day.suggestedEndAt) {
    items.push({
      key: 'crew',
      icon: <Users strokeWidth={1.75} />,
      title: t('context.crewTitle'),
      body: t('context.crewBody', { time: format.time(day.suggestedEndAt, zone) }),
    });
  }
  return (
    <Card title={t('context.title')} description={t('context.description')} flush>
      <ul className="flex flex-col divide-y divide-admin-border-default">
        {items.length === 0 ? (
          <li className="px-16 py-12 fga-body-default text-admin-text-tertiary">{t('context.noSessions')}</li>
        ) : (
          items.map((item) => (
            <li key={item.key} className="flex gap-12 px-16 py-12">
              <span aria-hidden className="mt-2 flex text-admin-text-tertiary [&_svg]:size-16">
                {item.icon}
              </span>
              <div className="flex min-w-0 flex-col gap-2">
                <p className="fga-body-strong text-text-primary">{item.title}</p>
                <p className="fga-body-default text-admin-text-tertiary">{item.body}</p>
              </div>
            </li>
          ))
        )}
        <li className="flex flex-wrap items-center gap-x-16 gap-y-4 px-16 py-12 fga-caption text-admin-text-tertiary">
          <span>{t('context.target', { value: format.duration(day.targetMinutes) })}</span>
          {day.statuses.map((status) => (
            <StatusMark key={status} tone="warning" className="fga-caption">
              {t(`dayStatus.${status}`)}
            </StatusMark>
          ))}
        </li>
      </ul>
    </Card>
  );
}

function EffectCard({
  correction,
  day,
  dayState,
}: {
  correction: Correction;
  day: TimesheetDay | undefined;
  dayState: 'pending' | 'error' | 'success' | 'hidden';
}) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const requested = correction.requestedWorkedMinutes;
  const now = day?.workedMinutes;
  let content: ReactNode;
  if (correction.status === 'PENDING') {
    content =
      requested === undefined ? (
        <p className="fga-body-default text-admin-text-tertiary">{t('effect.unknown')}</p>
      ) : (
        <DetailList>
          <DetailRow label={format.day(correction.date)}>
            {now !== undefined ? (
              <ChangeCell
                from={format.duration(now)}
                to={format.duration(requested)}
                label={t('effect.changeLabel', {
                  from: format.duration(now),
                  to: format.duration(requested),
                })}
              />
            ) : (
              <span className="fga-body-strong tabular-nums">
                {t('effect.ifApproved', { value: format.duration(requested) })}
              </span>
            )}
          </DetailRow>
        </DetailList>
      );
  } else if (correction.status === 'APPROVED') {
    const applied = now ?? requested;
    content = (
      <p className="fga-body-default text-text-primary">
        {applied !== undefined
          ? t('effect.applied', { day: format.day(correction.date), value: format.duration(applied) })
          : t('effect.appliedNoValue')}
      </p>
    );
  } else {
    content = (
      <p className="fga-body-default text-admin-text-secondary">
        {now !== undefined
          ? t('effect.unchangedWith', { day: format.day(correction.date), value: format.duration(now) })
          : t('effect.unchanged')}
      </p>
    );
  }
  return (
    <Card title={t('effect.title')}>
      <div className="flex flex-col gap-8">
        {content}
        {dayState === 'success' && correction.status === 'PENDING' ? (
          <p className="fga-caption text-admin-text-tertiary">{t('effect.note')}</p>
        ) : null}
      </div>
    </Card>
  );
}

function HistoryCard({ correction }: { correction: Correction }) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const earlier = useEmployeeCorrections(correction.employee.id);
  const entries: HistoryEntry[] = [];
  if (correction.decidedAt) {
    entries.push({
      key: 'decided',
      current: true,
      title: t(`history.${correction.status}`),
      meta: [correction.decidedByName, format.moment(correction.decidedAt)].filter(Boolean).join(' · '),
      quote: correction.response,
    });
  } else if (correction.status === 'PENDING' && correction.reviewerName) {
    entries.push({
      key: 'waiting',
      current: true,
      title: t('history.waiting'),
      meta: t('history.reviewer', { name: correction.reviewerName }),
    });
  }
  entries.push({
    key: 'submitted',
    current: entries.length === 0,
    title: t('history.submitted'),
    meta: `${correction.employee.displayName} · ${format.moment(correction.submittedAt)}`,
  });
  const others = (earlier.data?.items ?? []).filter((item) => item.id !== correction.id);
  return (
    <Card title={t('history.title')}>
      <div className="flex flex-col gap-16">
        <History entries={entries} label={t('history.title')} />
        {others.length > 0 ? (
          <div className="flex flex-col gap-8 border-t border-admin-border-default pt-12">
            <p className="fga-label text-admin-text-tertiary">{t('history.earlier')}</p>
            <ul className="flex flex-col gap-6">
              {others.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-8">
                  <Link
                    href={recordRoutes.timeCorrection(item.id)}
                    className="min-w-0 truncate rounded-cell fga-body-default text-text-primary outline-none hover:underline focus-visible:shadow-focus-ring"
                  >
                    {format.day(item.date)}
                  </Link>
                  <StatusBadge status={item.status} className="fga-caption" />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function DecisionOutcome({ correction, queue }: { correction: Correction; queue: QueueInfo }) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const can = useCan();
  if (correction.status === 'PENDING') {
    return (
      <Card title={t('review.decisionTitle')}>
        <p className="fga-body-default text-admin-text-tertiary">{t('review.readOnly')}</p>
      </Card>
    );
  }
  const decided = correction.status === 'APPROVED' || correction.status === 'REJECTED';
  return (
    <Card title={t('review.decisionTitle')}>
      <div className="flex flex-col gap-12">
        <Banner
          tone={
            correction.status === 'APPROVED'
              ? 'success'
              : correction.status === 'REJECTED'
                ? 'danger'
                : 'info'
          }
          title={
            decided && correction.decidedByName
              ? t(`outcome.${correction.status}By`, { name: correction.decidedByName })
              : t(`outcome.${correction.status}`)
          }
        >
          {correction.decidedAt ? format.moment(correction.decidedAt) : null}
        </Banner>
        {correction.response ? (
          <DetailList>
            <DetailRow label={t('outcome.message')}>“{correction.response}”</DetailRow>
          </DetailList>
        ) : null}
        {decided ? <p className="fga-caption text-admin-text-tertiary">{t('outcome.notified')}</p> : null}
        {queue.next && can('corrections.approve') ? (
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

function ApproveDialog({
  open,
  onOpenChange,
  correction,
  rows,
  value,
  message,
  onMessageChange,
  onConflict,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  correction: Correction;
  rows: readonly ComparisonRow[];
  value: (row: ComparisonRow, side: 'recorded' | 'requested') => string | undefined;
  message: string;
  onMessageChange: (message: string) => void;
  onConflict: () => void;
}) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const { approve } = useDecideCorrection(correction.id);
  const [error, setError] = useState<unknown>();
  const changed = rows.filter((row) => row.changed);

  function submit() {
    setError(undefined);
    approve.mutate(message.trim() || undefined, {
      onSuccess: (decided) => {
        onOpenChange(false);
        onMessageChange('');
        notify.success(
          decided.requestedWorkedMinutes !== undefined
            ? t('toast.approvedWith', {
                day: format.day(decided.date),
                value: format.duration(decided.requestedWorkedMinutes),
              })
            : t('toast.approved'),
        );
      },
      onError: (failure) => {
        if (
          failure instanceof ApiError &&
          (failure.isConflict || failure.code === 'CORRECTION_NOT_PENDING')
        ) {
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
      title={t('approveDialog.title')}
      subtitle={t('approveDialog.subtitle')}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={approve.isPending}>
            {t('approveDialog.cancel')}
          </Button>
          <Button variant="primary" onClick={submit} loading={approve.isPending}>
            {t('review.approve')}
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
          <DetailRow label={t('approveDialog.day')}>{format.dayFull(correction.date)}</DetailRow>
          {changed.map((row) => (
            <DetailRow key={row.field} label={t(`field.${row.field}`)}>
              <ChangeCell from={value(row, 'recorded') ?? t('noEntry')} to={value(row, 'requested') ?? ''} />
            </DetailRow>
          ))}
          {correction.requestedWorkedMinutes !== undefined ? (
            <DetailRow label={t('approveDialog.newTotal')}>
              <span className="fga-body-strong tabular-nums">
                {format.hours(correction.requestedWorkedMinutes)}
              </span>
            </DetailRow>
          ) : null}
        </DetailList>
        <Field
          label={t('review.message')}
          optional
          hint={t('review.messageHint', { count: message.length, max: RESPONSE_MAX })}
        >
          <Textarea
            value={message}
            maxLength={RESPONSE_MAX}
            onChange={(event) => onMessageChange(event.target.value)}
            rows={2}
          />
        </Field>
        <p className="fga-caption text-admin-text-tertiary">
          {t('approveDialog.notice', { name: correction.employee.displayName })}
        </p>
      </div>
    </Dialog>
  );
}

function RejectDialog({
  open,
  onOpenChange,
  correction,
  message,
  onMessageChange,
  onConflict,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  correction: Correction;
  message: string;
  onMessageChange: (message: string) => void;
  onConflict: () => void;
}) {
  const t = useTranslations('corrections');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const { reject } = useDecideCorrection(correction.id);
  const [error, setError] = useState<unknown>();
  const [missing, setMissing] = useState(false);

  function submit() {
    setError(undefined);
    const response = message.trim();
    if (!response) {
      setMissing(true);
      return;
    }
    reject.mutate(
      { response },
      {
        onSuccess: () => {
          onOpenChange(false);
          onMessageChange('');
          notify.success(t('toast.rejected'));
        },
        onError: (failure) => {
          if (
            failure instanceof ApiError &&
            (failure.isConflict || failure.code === 'CORRECTION_NOT_PENDING')
          ) {
            onOpenChange(false);
            onConflict();
          } else setError(failure);
        },
      },
    );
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
      subtitle={`${correction.employee.displayName} · ${format.dayFull(correction.date)}`}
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
          hint={t('rejectDialog.messageHint', { count: message.length, max: RESPONSE_MAX })}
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
