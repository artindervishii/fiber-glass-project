import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { isApiError } from '@/api';

import { useCreateLeaveRequest, useLeavePreview } from './api';
import { useCertificateActions, useCertificateEntries } from './certificates/hooks';
import {
  buildLeaveRequest,
  canSubmit,
  leaveFieldFor,
  leaveFormSchema,
  previewVerdict,
  type LeaveFormValues,
} from './leaveForm';
import type { LeaveRequest, LeaveType } from './types';

export interface UseLeaveRequestFormOptions {
  initialType: LeaveType;
  initialFrom?: string | null;
  initialTo?: string | null;
  /** `showDetails`: sick leave sent without a certificate on the server yet; its details say what is next. */
  onSubmitted: (request: LeaveRequest, outcome: { showDetails: boolean }) => void;
  /** Errors that belong to no field (no connection, server error, balance or overlap after all). */
  onError: (error: unknown) => void;
}

/** New leave request: values, live server preview, certificate files of the unsent form, submit. */
export function useLeaveRequestForm({
  initialType,
  initialFrom = null,
  initialTo = null,
  onSubmitted,
  onError,
}: UseLeaveRequestFormOptions) {
  const form = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveFormSchema),
    defaultValues: { type: initialType, from: initialFrom, to: initialTo, note: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const [type, from, to] = useWatch({ control: form.control, name: ['type', 'from', 'to'] });
  const preview = useLeavePreview({ type, startDate: from, endDate: to });
  const verdict = previewVerdict(type, preview.data);
  const create = useCreateLeaveRequest();
  const drafts = useCertificateEntries(null);
  const certificates = useCertificateActions();
  const [unpaidSubmitting, setUnpaidSubmitting] = useState(false);

  // Files picked in a form that was left without sending are not kept.
  const submitted = useRef(false);
  const draftIds = useRef<string[]>([]);
  useEffect(() => {
    draftIds.current = drafts.map((entry) => entry.id);
  }, [drafts]);
  const removeDrafts = certificates.remove;
  useEffect(
    () => () => {
      if (!submitted.current && draftIds.current.length > 0) removeDrafts(draftIds.current);
    },
    [removeDrafts],
  );

  const sickFiles = type === 'SICK' ? drafts : [];
  const uploading = sickFiles.some((entry) => entry.status === 'queued' || entry.status === 'uploading');
  const failed = sickFiles.some((entry) => entry.status === 'failed');

  const send = (takeShortfallAsUnpaid: boolean) =>
    form.handleSubmit(async (values) => {
      const uploaded = sickFiles.filter((entry) => entry.status === 'uploaded' && entry.document);
      const waiting = sickFiles.filter((entry) => !uploaded.includes(entry));
      try {
        const created = await create.mutateAsync(
          buildLeaveRequest(values, {
            documentIds: uploaded.map((entry) => entry.document?.id as string),
            takeShortfallAsUnpaid,
          }),
        );
        submitted.current = true;
        // Sent with the request: the local copies are no longer needed. The rest follow on their own.
        certificates.remove(uploaded.map((entry) => entry.id));
        if (waiting.length > 0)
          certificates.link(
            waiting.map((entry) => entry.id),
            created.id,
          );
        onSubmitted(created, { showDetails: created.type === 'SICK' && created.documents.length === 0 });
      } catch (error) {
        const fieldErrors = isApiError(error) ? error.fieldErrors : [];
        let attached = false;
        for (const fieldError of fieldErrors) {
          const field = leaveFieldFor(fieldError.field);
          if (!field) continue;
          attached = true;
          form.setError(field, { type: 'server', message: `server:${fieldError.code}` });
        }
        if (isApiError(error) && error.code === 'LEAVE_INVALID_RANGE') {
          attached = true;
          form.setError('to', { type: 'server', message: 'RANGE_INVALID' });
        }
        if (
          isApiError(error) &&
          (error.code === 'LEAVE_INSUFFICIENT_BALANCE' || error.code === 'LEAVE_OVERLAP')
        ) {
          // The balance changed since the preview: show the current numbers.
          void preview.refetch();
        }
        if (!attached) onError(error);
      }
    })();

  return {
    form,
    type,
    from,
    to,
    preview: preview.data,
    previewLoading: preview.isFetching && !preview.data,
    previewError: preview.isError ? preview.error : null,
    verdict,
    submitDisabled: !canSubmit(verdict) || uploading,
    submitting: create.isPending && !unpaidSubmitting,
    unpaidSubmitting: create.isPending && unpaidSubmitting,
    uploading,
    failed,
    drafts: sickFiles,
    certificates,
    submit: () => send(false),
    submitWithUnpaid: async () => {
      setUnpaidSubmitting(true);
      try {
        await send(true);
      } finally {
        setUnpaidSubmitting(false);
      }
    },
  };
}
