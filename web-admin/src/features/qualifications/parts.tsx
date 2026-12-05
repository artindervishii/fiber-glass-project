'use client';

import { Check, ChevronDown, CircleX, Clock, Paperclip } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useId, useState } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { controlClasses, useFieldControl } from '@/components/form/Field';
import { SearchInput } from '@/components/form/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { EmptyValue } from '@/components/table/cells';
import { useEmployees } from '@/features/employees/api';
import { useFormat } from '@/features/reports/format';
import { useDebounced } from '@/features/search/api';
import { ApiError, type FieldErrorCode } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { cn } from '@/lib/cn';
import type { Qualification, QualificationStatus } from './api';
import { STATUS_TONE } from './qualificationView';

const STATUS_ICON = { VALID: undefined, EXPIRING_SOON: Clock, EXPIRED: CircleX } as const;

/** The backend's status as a mark: a dot for valid, a clock for expiring soon, a cross for expired. */
export function QualificationStatusMark({
  status,
  children,
  className,
}: {
  status: QualificationStatus;
  /** Text instead of the status name (the matrix shows the short expiry date). */
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('qualifications.status');
  return (
    <StatusMark tone={STATUS_TONE[status]} icon={STATUS_ICON[status]} className={className}>
      {children ?? t(status)}
    </StatusMark>
  );
}

/** "in 23 days", "expires today", "expired 12 days ago", from the backend's days until expiry. */
export function useDaysText() {
  const t = useTranslations('qualifications.days');
  return useCallback(
    (days: number | undefined): string | undefined => {
      if (days === undefined) return undefined;
      if (days === 0) return t('today');
      return days > 0 ? t('left', { count: days }) : t('ago', { count: -days });
    },
    [t],
  );
}

/**
 * The expiry date over the days left or since (tabular digits), or "No expiry". Below the tablet width the days
 * wrap instead of keeping the column wide, so the record's own cell keeps its room.
 */
export function ExpiryCell({ record }: { record: Pick<Qualification, 'expiresOn' | 'daysUntilExpiry'> }) {
  const t = useTranslations('qualifications');
  const format = useFormat();
  const days = useDaysText();
  if (!record.expiresOn) return <EmptyValue label={t('noExpiry')} />;
  const left = days(record.daysUntilExpiry);
  return (
    <div className="min-w-0">
      <p className="fga-body-default whitespace-nowrap text-text-primary tabular-nums">
        {format.date(record.expiresOn)}
      </p>
      {left ? (
        <p className="fga-caption text-admin-text-tertiary tabular-nums tablet:truncate">{left}</p>
      ) : null}
    </div>
  );
}

/** The qualification's name, with a paperclip when a certificate is attached. */
export function QualificationName({ record }: { record: Pick<Qualification, 'type' | 'documentId'> }) {
  const t = useTranslations('qualifications');
  return (
    <>
      {record.type.name}
      {record.documentId ? (
        <Paperclip
          aria-label={t('certificateAttached')}
          className="ml-4 inline-block size-12 align-middle text-admin-text-tertiary"
          strokeWidth={1.75}
        />
      ) : null}
    </>
  );
}

/**
 * Below the tablet width the overview hides its Qualification and Status columns; these lines go under the
 * employee instead, so a phone still shows which certificate a row is about and where it stands.
 */
export function NarrowRecordLines({
  record,
}: {
  record: Pick<Qualification, 'type' | 'documentId' | 'status'>;
}) {
  return (
    <div className="mt-2 flex flex-col items-start gap-2 tablet:hidden">
      <p className="fga-body-default text-text-primary">
        <QualificationName record={record} />
      </p>
      <QualificationStatusMark status={record.status} />
    </div>
  );
}

/** The status as the list and the profile tab show it; the days left or since are under the expiry date. */
export function StatusCell({ record }: { record: Pick<Qualification, 'status'> }) {
  return <QualificationStatusMark status={record.status} />;
}

const KNOWN_FIELD_CODES = new Set<string>([
  'REQUIRED',
  'INVALID',
  'INVALID_FORMAT',
  'TOO_SHORT',
  'TOO_LONG',
  'TOO_SMALL',
  'TOO_LARGE',
  'NOT_ALLOWED',
]);

/** Field-error text for any code, including codes this dashboard has no own text for ("please check"). */
export function useFieldText() {
  const t = useTranslations('errors.field');
  return useCallback(
    (code: string | undefined) =>
      code && KNOWN_FIELD_CODES.has(code) ? t(code as FieldErrorCode) : t('default'),
    [t],
  );
}

/** The field errors of a refused request that name one of `fields`, as `{ field: message }`. */
export function serverFieldErrors<F extends string>(
  error: unknown,
  fields: Readonly<Record<string, F>>,
  message: (code: string) => string,
): Partial<Record<F, string>> {
  if (!(error instanceof ApiError)) return {};
  const result: Partial<Record<F, string>> = {};
  for (const fieldError of error.fieldErrors) {
    const field = Object.hasOwn(fields, fieldError.field) ? fields[fieldError.field] : undefined;
    if (field && !result[field]) result[field] = message(fieldError.code);
  }
  return result;
}

export interface PickedPerson {
  id: string;
  name: string;
  employeeNumber?: string;
}

/**
 * A form control that picks one active employee: a select-like trigger and a searchable list (name or employee
 * number). Reads its id and error state from the surrounding Field.
 */
export function EmployeeField({
  value,
  onChange,
  placeholder,
  disabled = false,
}: {
  value: PickedPerson | undefined;
  onChange: (person: PickedPerson) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const t = useTranslations('qualifications.employeePicker');
  const field = useFieldControl();
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const listId = useId();
  const search = useDebounced(text.trim(), 200);
  const list = useEmployees(
    {
      page: 0,
      size: 8,
      sort: { field: 'lastName', direction: 'asc' },
      active: true,
      ...(search ? { search } : {}),
    },
    open,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          id={field.id}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || undefined}
          aria-required={field.required || undefined}
          className={cn(controlClasses(), 'justify-between text-left disabled:cursor-not-allowed')}
        >
          <span className={cn('min-w-0 truncate', !value && 'text-admin-text-tertiary')}>
            {value ? [value.name, value.employeeNumber].filter(Boolean).join(' · ') : placeholder}
          </span>
          <ChevronDown aria-hidden className="size-16 shrink-0 text-admin-text-tertiary" strokeWidth={1.75} />
        </button>
      </PopoverTrigger>
      <PopoverContent label={t('label')} className="flex w-menu flex-col gap-8 p-8">
        <SearchInput
          value={text}
          onValueChange={setText}
          placeholder={t('search')}
          aria-label={t('search')}
          autoFocus
        />
        {list.isPending ? (
          <p role="status" className="flex items-center gap-8 px-4 fga-body-default text-admin-text-tertiary">
            <Spinner />
            {t('searching')}
          </p>
        ) : list.isError ? (
          <p role="alert" className="px-4 fga-body-default text-status-danger-text">
            {t('failed', { reason: errorMessage(list.error) })}
          </p>
        ) : list.data.items.length === 0 ? (
          <p className="px-4 fga-body-default text-admin-text-tertiary">{t('noMatches')}</p>
        ) : (
          <ul id={listId} role="listbox" aria-label={t('label')} className="flex flex-col">
            {list.data.items.map((employee) => {
              const picked = value?.id === employee.id;
              return (
                <li key={employee.id} role="option" aria-selected={picked}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({
                        id: employee.id,
                        name: employee.displayName,
                        employeeNumber: employee.employeeNumber,
                      });
                      setOpen(false);
                      setText('');
                    }}
                    className="flex w-full items-center gap-8 rounded-control px-6 py-6 text-left outline-none hover:bg-status-neutral-subtle focus-visible:shadow-focus-ring"
                  >
                    <Avatar name={employee.displayName} size="small" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate fga-body-default text-text-primary">
                        {employee.displayName}
                      </span>
                      <span className="truncate fga-caption text-admin-text-tertiary">
                        {[employee.employeeNumber, employee.team?.name].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {picked ? (
                      <Check aria-hidden className="size-16 shrink-0 text-text-primary" strokeWidth={2} />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {list.data && list.data.totalItems > list.data.items.length ? (
          <p className="px-4 fga-caption text-admin-text-tertiary">{t('refine')}</p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
