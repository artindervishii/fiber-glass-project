'use client';

import { CircleCheck, Info, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Field } from '@/components/form/Field';
import { Textarea } from '@/components/form/Textarea';
import { Dialog } from '@/components/overlay/Dialog';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { type ReviewTarget, useApproveWeeks, useRequestClarification, type WeekReview } from './api';
import { useDayFormat, useDurationFormat } from './format';

const NOTE_MAX = 500;
const MESSAGE_MAX = 1000;
/** Names listed in the approve dialog before "and N more". */
const LISTED_NAMES = 4;

const target = (review: WeekReview): ReviewTarget => ({
  employeeId: review.employee.id,
  weekStart: review.weekStart,
  version: review.version,
});

/**
 * Approve one or more employees' weeks (one request each; the backend checks every week). Nothing is locked: a
 * later approved correction or recorded time reopens the week, which then shows as reopened.
 *
 * Mount it only while open, so each opening starts fresh.
 */
export function ApproveDialog({
  reviews,
  isoWeek,
  onOpenChange,
  onApproved,
}: {
  reviews: readonly WeekReview[];
  isoWeek?: number;
  onOpenChange: (open: boolean) => void;
  /** Called with the employees whose week was approved (to clear a selection). */
  onApproved?: (employeeIds: string[]) => void;
}) {
  const t = useTranslations('hours.approve');
  const tWeek = useTranslations('hours.week');
  const errorMessage = useErrorMessage();
  const day = useDayFormat();
  const { duration, signed } = useDurationFormat();
  const formId = useId();
  const approve = useApproveWeeks();
  const [note, setNote] = useState('');
  const [failures, setFailures] = useState<{ name: string; reason: string }[]>([]);
  const [stale, setStale] = useState(false);
  const first = reviews[0];
  if (!first) return null;
  const single = reviews.length === 1 ? first : undefined;
  const running = reviews.some((review) => !review.weekComplete);
  const range = day.range(first.weekStart, first.weekEnd);
  const names = reviews.slice(0, LISTED_NAMES).map((review) => review.employee.displayName);

  const submit = () => {
    setFailures([]);
    approve.mutate(
      { targets: reviews.map(target), note: note.trim() || undefined },
      {
        onSuccess: ({ approved, failed }) => {
          if (approved.length > 0) {
            notify.success(
              t('approved', { count: approved.length, name: approved[0]?.employee.displayName ?? '' }),
            );
            onApproved?.(approved.map((review) => review.employee.id));
          }
          if (failed.length === 0) {
            onOpenChange(false);
            return;
          }
          if (single && failed[0]?.error instanceof ApiError && failed[0].error.isConflict) {
            setStale(true);
            return;
          }
          setFailures(
            failed.map(({ target: failedTarget, error }) => ({
              name:
                reviews.find((review) => review.employee.id === failedTarget.employeeId)?.employee
                  .displayName ?? '',
              reason: error instanceof ApiError && error.isConflict ? t('changedSince') : errorMessage(error),
            })),
          );
        },
      },
    );
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={onOpenChange}
        busy={approve.isPending}
        icon={<CircleCheck strokeWidth={1.75} />}
        tone="success"
        title={t('title', { count: reviews.length })}
        subtitle={t('subtitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={approve.isPending}>
              {failures.length > 0 ? t('close') : t('cancel')}
            </Button>
            {failures.length === 0 ? (
              <Button type="submit" form={formId} variant="primary" loading={approve.isPending}>
                {t('confirm', { count: reviews.length })}
              </Button>
            ) : null}
          </>
        }
      >
        <form
          id={formId}
          noValidate
          className="flex flex-col gap-field-gap"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {failures.length > 0 ? (
            <Banner tone="danger" title={t('failedTitle', { count: failures.length })}>
              <ul className="flex flex-col gap-2">
                {failures.map((failure) => (
                  <li key={failure.name}>{t('failedRow', failure)}</li>
                ))}
              </ul>
            </Banner>
          ) : null}
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-16 gap-y-8 rounded-card border border-admin-border-default p-16 fga-body-default">
            <dt className="text-admin-text-tertiary">{t('period')}</dt>
            <dd className="text-text-primary tabular-nums">
              {isoWeek ? tWeek('label', { week: isoWeek, range }) : range}
            </dd>
            {single ? (
              <>
                <dt className="text-admin-text-tertiary">{t('employee')}</dt>
                <dd className="text-text-primary">
                  {single.employee.displayName}
                  {single.team ? (
                    <span className="text-admin-text-tertiary"> · {single.team.name}</span>
                  ) : null}
                </dd>
                <dt className="text-admin-text-tertiary">{t('worked')}</dt>
                <dd className="text-text-primary tabular-nums">
                  {t('workedValue', {
                    worked: duration(single.workedMinutes),
                    target: duration(single.targetMinutes),
                  })}
                </dd>
                {single.overtimeMinutes > 0 ? (
                  <>
                    <dt className="text-admin-text-tertiary">{t('overtime')}</dt>
                    <dd className="text-text-primary tabular-nums">{signed(single.overtimeMinutes)}</dd>
                  </>
                ) : null}
                {single.missingMinutes > 0 ? (
                  <>
                    <dt className="text-admin-text-tertiary">{t('missing')}</dt>
                    <dd className="text-status-danger-text tabular-nums">
                      {duration(single.missingMinutes)}
                    </dd>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <dt className="text-admin-text-tertiary">{t('timesheets')}</dt>
                <dd className="text-text-primary">
                  {names.join(', ')}
                  {reviews.length > LISTED_NAMES
                    ? ` ${t('more', { count: reviews.length - LISTED_NAMES })}`
                    : null}
                </dd>
              </>
            )}
          </dl>
          {single && single.openIssueDays > 0 ? (
            <Banner tone="warning" title={t('issuesTitle', { count: single.openIssueDays })}>
              {t('issuesBody')}
            </Banner>
          ) : null}
          {running ? (
            <Banner tone="info" title={t('runningTitle')}>
              {t('runningBody')}
            </Banner>
          ) : null}
          <Field label={t('note')} optional hint={t('noteHint')}>
            <Textarea
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={failures.length > 0}
            />
          </Field>
        </form>
      </Dialog>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}

const TOPICS = ['missingEntry', 'shortDay', 'longBreak', 'wrongJobSite'] as const;
type Topic = (typeof TOPICS)[number];

/**
 * Ask the employee about their week; the question reaches them in the app's notifications. A topic fills in a
 * starting text that can be edited. Mount it only while open.
 */
export function ClarifyDialog({
  review,
  onOpenChange,
}: {
  review: WeekReview;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('hours.clarify');
  const errorMessage = useErrorMessage();
  const day = useDayFormat();
  const { duration } = useDurationFormat();
  const formId = useId();
  const clarify = useRequestClarification();
  const [topic, setTopic] = useState<Topic>();
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState<string>();
  const [failure, setFailure] = useState<unknown>();
  const [stale, setStale] = useState(false);
  const name = review.employee.displayName;

  const pickTopic = (next: Topic) => {
    setTopic(next);
    setMessage(t(`template.${next}`));
    setMessageError(undefined);
  };

  const submit = () => {
    setFailure(undefined);
    const text = message.trim();
    if (!text) {
      setMessageError(t('messageRequired'));
      return;
    }
    clarify.mutate(
      { target: target(review), message: text },
      {
        onSuccess: () => {
          notify.success(t('sent', { name }));
          onOpenChange(false);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.isConflict) setStale(true);
          else setFailure(error);
        },
      },
    );
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={onOpenChange}
        busy={clarify.isPending}
        title={t('title')}
        subtitle={t('subtitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={clarify.isPending}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              icon={<Send strokeWidth={1.75} />}
              loading={clarify.isPending}
            >
              {t('send')}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          className="flex flex-col gap-field-gap"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {failure ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(failure)}
            </Banner>
          ) : null}
          <div className="flex flex-col gap-2 rounded-card border border-admin-border-default px-16 py-12">
            <p className="fga-body-strong text-text-primary">
              {name} · {day.range(review.weekStart, review.weekEnd)}
            </p>
            <p className="fga-caption text-admin-text-tertiary tabular-nums">
              {t('summary', {
                worked: duration(review.workedMinutes),
                target: duration(review.targetMinutes),
              })}
              {review.missingMinutes > 0
                ? ` · ${t('missing', { missing: duration(review.missingMinutes) })}`
                : null}
            </p>
          </div>
          <fieldset className="flex flex-col gap-8">
            <legend className="mb-8 fga-label text-text-primary">{t('topics')}</legend>
            <div className="flex flex-wrap gap-8">
              {TOPICS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={topic === option}
                  onClick={() => pickTopic(option)}
                  className={cn(
                    'h-32 rounded-control border px-12 fga-label transition-colors duration-150 outline-none',
                    'focus-visible:shadow-focus-ring',
                    topic === option
                      ? 'border-action-primary bg-accent-subtle text-admin-accent-strong'
                      : 'border-admin-border-default text-text-primary hover:bg-admin-surface-subtle',
                  )}
                >
                  {t(`topic.${option}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label={t('message')} error={messageError} hint={t('messageHint')}>
            <Textarea
              rows={4}
              maxLength={MESSAGE_MAX}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                if (messageError) setMessageError(undefined);
              }}
            />
          </Field>
          <p className="flex items-start gap-8 fga-caption text-admin-text-tertiary">
            <Info aria-hidden className="mt-2 size-12 shrink-0" strokeWidth={2} />
            {t('notified', { name })}
          </p>
        </form>
      </Dialog>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
