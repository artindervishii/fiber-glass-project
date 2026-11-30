import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { isApiError } from '@/api';
import type { TimesheetDay } from '@/features/hours/types';

import { useCorrectionPreview, useCreateCorrection } from './api';
import {
  buildCorrectionRequest,
  correctionFormSchema,
  formFieldFor,
  initialValues,
  reasonChoices,
  targetSession,
  validRequest,
  type CorrectionFormValues,
} from './correctionForm';
import type { CorrectionReason, TimeCorrection } from './types';

export interface UseCorrectionFormOptions {
  day: TimesheetDay;
  sessionId?: string;
  reason: CorrectionReason | null;
  onSubmitted: (correction: TimeCorrection) => void;
  /** Errors the form can't attach to a field (no connection, CORRECTION_INVALID, server error). */
  onError: (error: unknown) => void;
}

/** Correction form state, validation, preview and submit. The screen only renders. */
export function useCorrectionForm({
  day,
  sessionId,
  reason,
  onSubmitted,
  onError,
}: UseCorrectionFormOptions) {
  const session = useMemo(() => targetSession(day, sessionId), [day, sessionId]);
  const defaults = useMemo(() => initialValues(day, session, reason), [day, session, reason]);
  const form = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionFormSchema),
    defaultValues: defaults,
    mode: 'onTouched',
    reValidateMode: 'onChange',
  });
  const create = useCreateCorrection();
  const [start, end, breakMinutes, chosenReason] = useWatch({
    control: form.control,
    name: ['start', 'end', 'breakMinutes', 'reason'],
  });
  // The note doesn't change the minutes: left out so typing it asks nothing new.
  const previewBody = useMemo(
    () => validRequest(day, session, { start, end, breakMinutes, reason: chosenReason, note: '' }),
    [day, session, start, end, breakMinutes, chosenReason],
  );
  const previewQuery = useCorrectionPreview(previewBody);
  /** Server's day total if approved; `invalid` draws "–:––", `hidden` while loading or offline. */
  const preview: { minutes: number } | 'invalid' | 'hidden' = !previewBody
    ? 'invalid'
    : previewQuery.data
      ? { minutes: previewQuery.data.requestedWorkedMinutes }
      : 'hidden';
  const suggested =
    Boolean(day.suggestedEndAt) && (!session?.endedAt || session.flags.includes('MISSING_CLOCK_OUT'));

  const submit = form.handleSubmit(async (values) => {
    try {
      const created = await create.mutateAsync(buildCorrectionRequest(day, session, values));
      onSubmitted(created);
    } catch (error) {
      const fieldErrors = isApiError(error) ? error.fieldErrors : [];
      let attached = false;
      for (const fieldError of fieldErrors) {
        const field = formFieldFor(fieldError.field);
        if (!field) continue;
        attached = true;
        form.setError(field, { type: 'server', message: `server:${fieldError.code}` });
      }
      if (!attached) onError(error);
    }
  });

  return {
    form,
    session,
    reasons: reasonChoices(session),
    preview,
    suggestedEndAt: suggested ? day.suggestedEndAt : undefined,
    submit,
    submitting: create.isPending,
    hasErrors: Object.keys(form.formState.errors).length > 0,
  };
}
