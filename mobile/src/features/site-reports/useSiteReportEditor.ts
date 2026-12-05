import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isApiError } from '@/api';
import { useCurrentUser } from '@/features/auth';
import type { Language } from '@/i18n';
import { useOfflineStore } from '@/offline/store';

import { fetchSiteReport, siteReportKeys, submitSiteReport, updateSiteReport } from './api';
import {
  contentKey,
  draftErrors,
  formFromReport,
  serverFieldErrors,
  submitErrors,
  toUpdateRequest,
  withoutError,
  type FormErrors,
  type SiteReportForm,
} from './form';
import type { SiteReportResponse, SiteReportUpdateRequest } from './types';
import { clearUnsaved, readUnsaved, writeUnsaved } from './unsaved';

/** Pause after the last keystroke before the draft goes to the server. */
export const AUTOSAVE_DELAY_MS = 2500;
/** Pause before typed text is written to the phone (it is also written when leaving or backgrounding). */
const LOCAL_WRITE_DELAY_MS = 400;

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; atMs: number }
  /** Typed text only on this phone (offline, or the last save failed). */
  | { kind: 'local' }
  | { kind: 'conflict' };

export type SubmitResult = 'submitted' | 'invalid' | 'failed';

export interface SiteReportEditor {
  form: SiteReportForm;
  update: (change: Partial<SiteReportForm>, clears?: string[]) => void;
  errors: FormErrors;
  saveState: SaveState;
  /** Something typed is not on the server yet. */
  unsent: boolean;
  /** The text was restored from this phone when the screen opened. */
  restored: boolean;
  /** Typed changes were dropped because the report is no longer a draft. */
  discardedLocal: boolean;
  /** Marks the fields a draft save holds back (`draft`) or that block submitting (`submit`); true when none. */
  validate: (kind: 'draft' | 'submit') => boolean;
  /** Saves now; resolves false when nothing could be saved. */
  saveNow: () => Promise<boolean>;
  /** Overwrites a report that changed elsewhere with the text typed here. */
  keepMine: () => Promise<boolean>;
  submit: () => Promise<SubmitResult>;
  submitting: boolean;
  /** The error of the last failed save, submit or "keep mine" (read after awaiting one of them). */
  lastError: () => unknown;
  /** After a photo was added or removed: adopt the server's new version if nobody changed the text. */
  adoptServerVersion: (fresh: SiteReportResponse) => void;
}

export function useSiteReportEditor(
  report: SiteReportResponse,
  language: Language | undefined,
): SiteReportEditor {
  const userId = useCurrentUser()?.id;
  const online = useOfflineStore((s) => s.online);
  const client = useQueryClient();
  const reportId = report.id;
  const draft = report.status === 'DRAFT';

  const [initial] = useState(() => {
    const local = userId ? readUnsaved(userId, reportId) : null;
    // Restored text is saved against the version it was typed on: if the report changed elsewhere since,
    // the save gets a conflict and the user chooses, instead of the text silently replacing that change.
    if (local && draft)
      return { form: local.form, version: local.baseVersion, restored: true, discarded: false };
    if (local && userId) clearUnsaved(userId, reportId);
    return {
      form: formFromReport(report, language),
      version: report.version,
      restored: false,
      discarded: Boolean(local),
    };
  });
  const [form, setForm] = useState<SiteReportForm>(initial.form);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saveState, setSaveState] = useState<SaveState>(
    initial.restored ? { kind: 'local' } : { kind: 'idle' },
  );
  const [submitting, setSubmitting] = useState(false);
  /** Content the server has (as last sent or loaded); the ref is for saves, the state for rendering. */
  const [savedKey, setSavedKey] = useState(() =>
    contentKey(toUpdateRequest(formFromReport(report, language), 0).request),
  );
  const savedKeyRef = useRef(savedKey);
  const lastErrorRef = useRef<unknown>(null);
  const lastError = useCallback(() => lastErrorRef.current, []);

  /** The newest form, also between a change and the next render. */
  const formRef = useRef(initial.form);
  const versionRef = useRef(initial.version);
  const savingRef = useRef<Promise<boolean> | null>(null);
  const mountedRef = useRef(true);
  const conflictRef = useRef(false);

  const built = useMemo(() => toUpdateRequest(form, 0), [form]);
  const unsent = draft && contentKey(built.request) !== savedKey;
  const keepLocally = draft && (unsent || built.held);

  const markSaved = useCallback((key: string) => {
    savedKeyRef.current = key;
    if (mountedRef.current) setSavedKey(key);
  }, []);

  const invalidateLists = useCallback(() => {
    void client.invalidateQueries({ queryKey: ['siteReports', userId, 'list'] });
    void client.invalidateQueries({ queryKey: ['siteReports', userId, 'day'] });
  }, [client, userId]);

  const persistLocal = useCallback(() => {
    if (!userId) return;
    const current = toUpdateRequest(formRef.current, 0);
    const needed =
      report.status === 'DRAFT' && (contentKey(current.request) !== savedKeyRef.current || current.held);
    if (needed) {
      writeUnsaved(userId, reportId, {
        form: formRef.current,
        baseVersion: versionRef.current,
        changedAtMs: Date.now(),
      });
    } else {
      clearUnsaved(userId, reportId);
    }
  }, [userId, reportId, report.status]);

  const safeSet = useCallback((apply: () => void) => {
    if (mountedRef.current) apply();
  }, []);

  /** One `PUT` with the given content; the caller makes sure only one runs at a time. */
  const put = useCallback(
    async (request: SiteReportUpdateRequest, key: string, sentForm: SiteReportForm, sentRows: number[]) => {
      try {
        const saved = await updateSiteReport(reportId, request);
        versionRef.current = saved.version;
        markSaved(key);
        conflictRef.current = false;
        client.setQueryData(siteReportKeys.detail(userId, reportId), saved);
        persistLocal();
        invalidateLists();
        lastErrorRef.current = null;
        safeSet(() => setSaveState({ kind: 'saved', atMs: Date.now() }));
        return true;
      } catch (error) {
        persistLocal();
        lastErrorRef.current = error;
        if (isApiError(error) && error.code === 'CONFLICT') {
          conflictRef.current = true;
          safeSet(() => setSaveState({ kind: 'conflict' }));
        } else {
          if (isApiError(error) && error.code === 'VALIDATION_FAILED') {
            const mapped = serverFieldErrors(error.fieldErrors, sentForm, sentRows);
            safeSet(() => setErrors((current) => ({ ...current, ...mapped.errors })));
          }
          safeSet(() => setSaveState({ kind: 'local' }));
        }
        return false;
      }
    },
    [reportId, client, userId, persistLocal, invalidateLists, safeSet, markSaved],
  );

  /** One save at a time; a save asked for meanwhile runs right after with the newest text. */
  const save = useCallback(async (): Promise<boolean> => {
    while (savingRef.current) await savingRef.current;
    const sentForm = formRef.current;
    const { request, sentRows } = toUpdateRequest(sentForm, versionRef.current);
    const key = contentKey(request);
    if (key === savedKeyRef.current) return true;
    safeSet(() => setSaveState({ kind: 'saving' }));
    const run = put(request, key, sentForm, sentRows);
    savingRef.current = run;
    try {
      return await run;
    } finally {
      if (savingRef.current === run) savingRef.current = null;
    }
  }, [put, safeSet]);

  const update = useCallback((change: Partial<SiteReportForm>, clears: string[] = []) => {
    const next = { ...formRef.current, ...change };
    formRef.current = next;
    setForm(next);
    if (clears.length > 0) {
      setErrors((current) => clears.reduce((acc, field) => withoutError(acc, field), current));
    }
  }, []);

  // Typed text goes to the phone shortly after each change.
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(persistLocal, LOCAL_WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [form, userId, persistLocal]);

  // And to the server after a pause, when online.
  useEffect(() => {
    if (!unsent || !online || conflictRef.current) return;
    const timer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [form, unsent, online, save]);

  // Leaving the screen or the app: write to the phone at once, and save if there is a connection.
  const leave = useCallback(() => {
    persistLocal();
    if (useOfflineStore.getState().online && !conflictRef.current) void save();
  }, [persistLocal, save]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') leave();
    });
    return () => subscription.remove();
  }, [leave]);

  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  }, [leave]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      leaveRef.current();
    };
  }, []);

  const validate = useCallback((kind: 'draft' | 'submit') => {
    const found = kind === 'draft' ? draftErrors(formRef.current) : submitErrors(formRef.current);
    setErrors(found);
    return Object.keys(found).length === 0;
  }, []);

  const saveNow = useCallback(async () => {
    persistLocal();
    const ok = await save();
    if (ok) safeSet(() => setSaveState({ kind: 'saved', atMs: Date.now() }));
    return ok;
  }, [persistLocal, save, safeSet]);

  const keepMine = useCallback(async () => {
    try {
      const fresh = await client.fetchQuery({
        queryKey: siteReportKeys.detail(userId, reportId),
        queryFn: () => fetchSiteReport(reportId),
        staleTime: 0,
      });
      if (fresh.status !== 'DRAFT') return false;
      versionRef.current = fresh.version;
      markSaved(contentKey(toUpdateRequest(formFromReport(fresh, language), 0).request));
      conflictRef.current = false;
      return await saveNow();
    } catch (error) {
      lastErrorRef.current = error;
      return false;
    }
  }, [client, userId, reportId, language, saveNow, markSaved]);

  const submit = useCallback(async (): Promise<SubmitResult> => {
    const found = submitErrors(formRef.current);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return 'invalid';
    }
    setSubmitting(true);
    try {
      if (!(await save())) return 'failed';
      const submitted = await submitSiteReport(reportId, versionRef.current);
      versionRef.current = submitted.version;
      client.setQueryData(siteReportKeys.detail(userId, reportId), submitted);
      if (userId) clearUnsaved(userId, reportId);
      invalidateLists();
      setErrors({});
      return 'submitted';
    } catch (error) {
      lastErrorRef.current = error;
      if (isApiError(error) && error.code === 'VALIDATION_FAILED') {
        const { sentRows } = toUpdateRequest(formRef.current, versionRef.current);
        setErrors(serverFieldErrors(error.fieldErrors, formRef.current, sentRows).errors);
        return 'invalid';
      }
      if (isApiError(error) && error.code === 'CONFLICT') {
        conflictRef.current = true;
        setSaveState({ kind: 'conflict' });
      }
      return 'failed';
    } finally {
      safeSet(() => setSubmitting(false));
    }
  }, [save, reportId, client, userId, invalidateLists, safeSet]);

  const adoptServerVersion = useCallback(
    (fresh: SiteReportResponse) => {
      const freshKey = contentKey(toUpdateRequest(formFromReport(fresh, language), 0).request);
      if (freshKey === savedKeyRef.current) versionRef.current = fresh.version;
    },
    [language],
  );

  // Offline, typed text that is not on the server is kept on the phone.
  const shownSaveState: SaveState =
    !online && keepLocally && saveState.kind !== 'conflict' ? { kind: 'local' } : saveState;

  return {
    form,
    update,
    errors,
    saveState: shownSaveState,
    unsent,
    restored: initial.restored,
    discardedLocal: initial.discarded,
    validate,
    saveNow,
    keepMine,
    submit,
    submitting,
    lastError,
    adoptServerVersion,
  };
}
