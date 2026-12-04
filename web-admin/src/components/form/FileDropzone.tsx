'use client';

import { CircleAlert, FileText, UploadCloud, X } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type DragEvent, type ReactNode, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

export interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  /** e.g. "application/pdf,image/jpeg,image/png" */
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  /** Second line: allowed types and size ("PDF, JPG or PNG · up to 10 MB"). */
  hint: ReactNode;
  className?: string;
}

/**
 * Dashed drop area from the Date range picker and file upload board. It only hands files to the caller,
 * which checks type and size against the backend's limits and uploads them.
 */
export function FileDropzone({
  onFiles,
  accept,
  multiple = false,
  disabled,
  hint,
  className,
}: FileDropzoneProps) {
  const t = useTranslations('common.upload');
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        'flex flex-col items-center gap-4 rounded-menu border border-dashed border-admin-border-input bg-admin-surface-subtle px-16 py-20 text-center transition-colors duration-150',
        dragging && 'border-border-focus bg-accent-subtle',
        disabled && 'opacity-60',
        className,
      )}
    >
      <UploadCloud aria-hidden className="mb-4 size-16 text-admin-text-tertiary" strokeWidth={1.75} />
      <p className="fga-body-default text-text-primary">
        {t('drop')}{' '}
        <label
          htmlFor={inputId}
          className="cursor-pointer font-medium text-text-accent underline-offset-2 hover:underline has-[:focus-visible]:shadow-focus-ring"
        >
          {t('browse')}
        </label>
      </p>
      <p className="fga-caption text-admin-text-tertiary">{hint}</p>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFiles(files);
          if (inputRef.current) inputRef.current.value = '';
        }}
      />
    </div>
  );
}

export type FileRowState =
  | { kind: 'uploading'; percent: number }
  | { kind: 'uploaded'; sizeBytes: number }
  | { kind: 'error'; message: string };

/** One file under the dropzone: uploading with a progress bar, uploaded with its size, or failed. */
export function FileRow({
  name,
  state,
  onRemove,
}: {
  name: string;
  state: FileRowState;
  onRemove?: () => void;
}) {
  const t = useTranslations('common.upload');
  const format = useFormatter();
  const failed = state.kind === 'error';
  return (
    <div
      className={cn(
        'flex items-center gap-8 rounded-control border px-12 py-8',
        failed
          ? 'border-status-danger/30 bg-status-danger-subtle'
          : 'border-admin-border-default bg-surface-default',
      )}
    >
      {failed ? (
        <CircleAlert aria-hidden className="size-16 shrink-0 text-status-danger-text" strokeWidth={1.75} />
      ) : (
        <FileText aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate fga-body-strong text-text-primary">{name}</p>
        {state.kind === 'uploading' ? (
          <span
            role="progressbar"
            aria-label={t('uploading', { percent: state.percent })}
            aria-valuenow={state.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 block h-4 overflow-hidden rounded-full bg-surface-sunken"
          >
            <span className="block h-full bg-action-primary" style={{ width: `${state.percent}%` }} />
          </span>
        ) : state.kind === 'uploaded' ? (
          <p className="fga-caption text-admin-text-tertiary">
            {t('uploaded', {
              size: format.number(state.sizeBytes / 1000, {
                style: 'unit',
                unit: 'kilobyte',
                maximumFractionDigits: 0,
              }),
            })}
          </p>
        ) : (
          <p role="alert" className="fga-caption text-status-danger-text">
            {state.message}
          </p>
        )}
      </div>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('remove', { name })}
          className="inline-flex size-control-small shrink-0 items-center justify-center rounded-control text-admin-text-tertiary outline-none hover:bg-status-neutral-subtle hover:text-text-primary focus-visible:shadow-focus-ring [&_svg]:size-16"
        >
          <X aria-hidden strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}
