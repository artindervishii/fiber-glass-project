'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox, RadioGroup } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Textarea } from '@/components/form/Textarea';
import { Dialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useClockTime, useDayFormat } from '../working-hours/format';
import { type AttendanceEvent, isSystemStop, useResolveEvent } from './api';
import { instantAt, localDateOf, localTimeOf } from './time';

type Decision = 'ACCEPT' | 'REJECT';

const NOTE_MAX = 500;

/**
 * Resolve an event that needs review: accept it as recorded or at a corrected time, or reject it (rejected events
 * don't count toward hours). A stop the system added at midnight can only be accepted, usually at the real end
 * time; the backend's suggestion (when the crew at the same site clocked out) is offered.
 *
 * Mount it only while open, so each opening starts fresh.
 */
export function ResolveDialog({
  event,
  workDate,
  suggestedEndAt,
  open,
  onOpenChange,
}: {
  event: AttendanceEvent;
  /**
   * The day the session counts toward. A system stop lands at midnight, i.e. on the next calendar day, so a
   * corrected end time is placed on the work day.
   */
  workDate?: string;
  /** From the day: when the crew at the same job site clocked out, for a missing clock-out. */
  suggestedEndAt?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('attendance.resolve');
  const tType = useTranslations('attendance.eventType');
  const errorMessage = useErrorMessage();
  const clock = useClockTime();
  const day = useDayFormat();
  const formId = useId();
  const resolve = useResolveEvent();
  const system = isSystemStop(event);
  const zone = event.timeZone;
  const date = workDate ?? localDateOf(event.occurredAt, zone);
  const suggested = system && suggestedEndAt ? localTimeOf(suggestedEndAt, zone) : undefined;
  const [decision, setDecision] = useState<Decision>('ACCEPT');
  const [changeTime, setChangeTime] = useState(system);
  const [time, setTime] = useState(suggested ?? localTimeOf(event.occurredAt, zone));
  const [note, setNote] = useState('');
  const [timeError, setTimeError] = useState<string>();
  const [failure, setFailure] = useState<unknown>();
  const [stale, setStale] = useState(false);

  const submit = () => {
    setFailure(undefined);
    setTimeError(undefined);
    let correctedOccurredAt: string | undefined;
    if (decision === 'ACCEPT' && changeTime) {
      if (!/^\d{2}:\d{2}$/.test(time)) {
        setTimeError(t('timeRequired'));
        return;
      }
      correctedOccurredAt = instantAt(date, time, zone);
      if (new Date(correctedOccurredAt).getTime() > Date.now()) {
        setTimeError(t('timeInFuture'));
        return;
      }
    }
    resolve.mutate(
      {
        eventId: event.id,
        body: {
          decision,
          ...(correctedOccurredAt ? { correctedOccurredAt } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      },
      {
        onSuccess: () => {
          notify.success(
            decision === 'ACCEPT'
              ? t('accepted', { name: event.employee.displayName })
              : t('rejected', { name: event.employee.displayName }),
          );
          onOpenChange(false);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.isConflict) setStale(true);
          else if (
            error instanceof ApiError &&
            error.fieldErrors.some((f) => f.field === 'correctedOccurredAt')
          ) {
            setTimeError(t('timeInFuture'));
          } else setFailure(error);
        },
      },
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        busy={resolve.isPending}
        title={t('title', { type: tType(event.type), name: event.employee.displayName })}
        subtitle={t('subtitle', { date: day.long(date), time: clock(event.occurredAt, zone) })}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={resolve.isPending}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form={formId}
              variant={decision === 'REJECT' ? 'danger' : 'primary'}
              loading={resolve.isPending}
            >
              {decision === 'REJECT' ? t('reject') : t('accept')}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          className="flex flex-col gap-field-gap"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {failure ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(failure)}
            </Banner>
          ) : null}
          {system ? (
            <Banner tone="warning" title={t('systemTitle')}>
              {t('systemBody', { time: clock(event.occurredAt, zone) })}
            </Banner>
          ) : null}
          <RadioGroup<Decision>
            aria-label={t('decision')}
            value={decision}
            onValueChange={setDecision}
            options={[
              { value: 'ACCEPT', label: t('acceptOption') },
              { value: 'REJECT', label: system ? t('rejectSystem') : t('rejectOption'), disabled: system },
            ]}
          />
          {decision === 'ACCEPT' ? (
            <div className="flex flex-col gap-8">
              <Checkbox
                checked={changeTime}
                onCheckedChange={setChangeTime}
                label={system ? t('endTime') : t('changeTime')}
              />
              {changeTime ? (
                <Field
                  label={t('time')}
                  hint={suggested ? t('suggested', { time: suggested }) : t('timeHint', { zone })}
                  error={timeError}
                  className="tablet:max-w-search-field"
                >
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              ) : null}
            </div>
          ) : (
            <p className="fga-body-default text-admin-text-secondary">{t('rejectHint')}</p>
          )}
          <Field label={t('note')} optional hint={t('noteHint')}>
            <Textarea rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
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
