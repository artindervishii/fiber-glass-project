'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';
import { type FieldValues, type Path, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { notify } from '@/components/feedback/Toaster';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import {
  type CompanySettings,
  settingsUpdate,
  type UpdateCompanySettings,
  useCompanySettings,
  useSaveCompanySettings,
} from './api';
import type { SaveStatus } from './SettingsUi';

export interface PolicyFormOptions<TInput extends FieldValues, TOutput> {
  settings: CompanySettings;
  schema: z.ZodType<TOutput, TInput>;
  /**
   * The form's values for the stored settings (numbers as text, so fields can hold what is typed). Must be a
   * stable, module-level function.
   */
  toValues: (settings: CompanySettings) => TInput;
  /** The parts of the settings this section changes. */
  toChanges: (values: TOutput, settings: CompanySettings) => Partial<Omit<UpdateCompanySettings, 'version'>>;
  /** Form fields named as the backend names them in VALIDATION_FAILED (`attendance.nearLimitMinutes`). */
  fields: readonly Path<TInput>[];
}

/**
 * One Settings section's form over the company settings. Saving sends the whole record with this section's
 * changes and the version it was loaded with; when someone saved in between, the backend answers 409 and the
 * section offers to reload instead of overwriting their change.
 */
export function usePolicyForm<TInput extends FieldValues, TOutput>({
  settings,
  schema,
  toValues,
  toChanges,
  fields,
}: PolicyFormOptions<TInput, TOutput>) {
  const t = useTranslations('settings');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const save = useSaveCompanySettings();
  const reloadQuery = useCompanySettings();
  const [conflict, setConflict] = useState(false);

  const form = useForm<TInput, unknown, TOutput>({
    resolver: zodResolver(schema),
    defaultValues: toValues(settings) as never,
  });
  const { isDirty } = form.formState;

  // Settings saved elsewhere (another section, a refetch) replace the shown values unless they are being
  // edited. `toValues` must be a stable (module-level) function.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(settings));
  }, [form, settings, toValues]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) =>
    void form.handleSubmit((values) => {
      save.mutate(settingsUpdate(settings, toChanges(values, settings)), {
        onSuccess: (saved) => {
          form.reset(toValues(saved));
          notify.success(t('savedToast'));
        },
        onError: (thrown) => {
          const error = ApiError.fromThrown(thrown);
          if (error.isConflict) {
            setConflict(true);
            return;
          }
          if (
            error.code === 'VALIDATION_FAILED' &&
            applyFieldErrors(error, form.setError, fieldMessage, fields)
          ) {
            return;
          }
          notify.error(t('saveFailed', { reason: errorMessage(error) }));
        },
      });
    })(event);

  async function reload() {
    const fresh = await reloadQuery.refetch();
    if (fresh.data) form.reset(toValues(fresh.data));
    setConflict(false);
  }

  const status: SaveStatus = save.isPending ? 'saving' : isDirty ? 'unsaved' : 'saved';

  return {
    form,
    onSubmit,
    status,
    saving: save.isPending,
    discard: () => form.reset(toValues(settings)),
    conflict: {
      open: conflict,
      onOpenChange: setConflict,
      onReload: () => void reload(),
      reloading: reloadQuery.isFetching,
    },
  };
}
