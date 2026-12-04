'use client';

import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { FieldControlProvider } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { cn } from '@/lib/cn';

/*
 * Building blocks of the Settings pages: a section header with the save status, cards of rows with the label and
 * hint on the left and the control on the right, and a floating bar to save or discard.
 */

export type SaveStatus = 'saved' | 'unsaved' | 'saving';

export function SettingsSectionHeader({
  title,
  description,
  status,
}: {
  title: string;
  description: string;
  status?: SaveStatus;
}) {
  const t = useTranslations('settings.status');
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-24 gap-y-4">
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="fga-heading-section text-text-primary">{title}</h2>
        <p className="fga-body-default text-admin-text-tertiary">{description}</p>
      </div>
      {status ? (
        <p role="status" className="pt-4 fga-body-default text-admin-text-tertiary">
          {t(status)}
        </p>
      ) : null}
    </header>
  );
}

/** A card of settings rows; rows run edge to edge with dividers. */
export function SettingsCard({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card title={title} actions={actions} flush className={className}>
      <div className="flex flex-col divide-y divide-admin-border-default">{children}</div>
    </Card>
  );
}

export interface SettingRowProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** The control(s) on the right; the first control takes the row's id and description. */
  children: ReactNode;
  className?: string;
}

/** One setting: label and hint on the left, the control on the right (wraps below on narrow screens). */
export function SettingRow({ label, hint, error, children, className }: SettingRowProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <FieldControlProvider value={{ id, describedBy, invalid: Boolean(error), required: false }}>
      <div
        className={cn('flex flex-wrap items-center justify-between gap-x-24 gap-y-8 px-16 py-12', className)}
      >
        <div className="flex min-w-0 flex-1 basis-setting-label flex-col gap-2">
          <label htmlFor={id} className="fga-body-strong text-text-primary">
            {label}
          </label>
          {hint ? (
            <p id={hintId} className="fga-caption text-admin-text-tertiary">
              {hint}
            </p>
          ) : null}
          {error ? (
            <p id={errorId} className="flex items-center gap-4 fga-label text-status-danger-text">
              <CircleAlert aria-hidden className="size-12 shrink-0" strokeWidth={2} />
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-8">{children}</div>
      </div>
    </FieldControlProvider>
  );
}

/** A short text before or after a control on a row ("after", "above 6 h"). */
export function RowText({ children }: { children: ReactNode }) {
  return <span className="fga-body-default text-admin-text-secondary">{children}</span>;
}

/** A number or h:mm field with its unit inside the frame ("30 min", "6:00 h"). */
export function UnitInput({
  unit,
  className,
  ...props
}: Omit<ComponentPropsWithRef<'input'>, 'size'> & { unit: string; invalid?: boolean }) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      containerClassName={cn('w-setting-number', className)}
      className="tabular-nums"
      trailing={<span className="fga-body-default">{unit}</span>}
      {...props}
    />
  );
}

/**
 * Save or discard a section's changes: fixed to the bottom of the window while there are any, so it stays in
 * reach on long pages.
 */
export function SaveBar({
  visible,
  saving,
  onDiscard,
  saveLabel,
}: {
  visible: boolean;
  saving: boolean;
  onDiscard: () => void;
  saveLabel?: string;
}) {
  const t = useTranslations('settings');
  if (!visible) return null;
  return (
    <div className="sticky bottom-16 z-10 flex flex-wrap items-center justify-between gap-12 rounded-card border border-admin-border-default bg-surface-raised py-8 pr-8 pl-16 shadow-overlay motion-safe:animate-fade-in">
      <p className="fga-body-default text-admin-text-secondary">{t('status.unsavedHint')}</p>
      <div className="flex items-center gap-8">
        <Button onClick={onDiscard} disabled={saving}>
          {t('discard')}
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {saving ? t('status.saving') : (saveLabel ?? t('save'))}
        </Button>
      </div>
    </div>
  );
}
