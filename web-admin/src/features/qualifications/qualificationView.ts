import type { StatusTone } from '@/components/feedback/StatusBadge';
import { addMonthsIso, type IsoDate } from '@/components/date/dates';
import type {
  Qualification,
  QualificationRequest,
  QualificationStatus,
  QualificationTypeRequest,
} from './api';

/*
 * How qualifications are shown and what the forms send. Statuses and days until expiry are the backend's; the
 * only date arithmetic here is the expiry the add form suggests from the type's default validity, which the
 * contract leaves to the dashboard.
 */

export const STATUS_TONE: Record<QualificationStatus, StatusTone> = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
};

/** The backend's limits on a record and a type. */
export const LIMITS = {
  certificateNumber: 80,
  issuer: 120,
  notes: 1000,
  typeName: 120,
  typeDescription: 500,
  validityMonths: { min: 1, max: 240 },
  reminderDays: { min: 0, max: 365 },
} as const;

export const DEFAULT_REMINDER_DAYS = 30;

/** The expiry a new record starts with: the issue date plus the type's default validity, if the type has one. */
export function suggestedExpiry(issuedOn: IsoDate | undefined, validityMonths: number | undefined) {
  if (!issuedOn || !validityMonths) return undefined;
  return addMonthsIso(issuedOn, validityMonths);
}

export interface QualificationValues {
  employee?: { id: string; name: string };
  typeId: string;
  issuedOn?: IsoDate;
  expiresOn?: IsoDate;
  certificateNumber: string;
  issuer: string;
  notes: string;
}

export function qualificationValues(record?: Qualification): QualificationValues {
  return {
    employee: record ? { id: record.employee.id, name: record.employee.displayName } : undefined,
    typeId: record?.type.id ?? '',
    issuedOn: record?.issuedOn,
    expiresOn: record?.expiresOn,
    certificateNumber: record?.certificateNumber ?? '',
    issuer: record?.issuer ?? '',
    notes: record?.notes ?? '',
  };
}

/** The request for a record: empty text left out, as the API expects for optional fields. */
export function qualificationBody(
  values: QualificationValues,
  documentId: string | undefined,
  version?: number,
): QualificationRequest {
  const text = (value: string) => value.trim() || undefined;
  const optional = {
    expiresOn: values.expiresOn,
    certificateNumber: text(values.certificateNumber),
    issuer: text(values.issuer),
    notes: text(values.notes),
    documentId,
    version,
  };
  return {
    typeId: values.typeId,
    issuedOn: values.issuedOn ?? '',
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
  };
}

export interface TypeValues {
  name: string;
  description: string;
  /** Text of the number fields, so an empty field stays empty while typing. */
  defaultValidityMonths: string;
  reminderDays: string;
  active: boolean;
}

export function typeValues(type?: {
  name: string;
  description?: string;
  defaultValidityMonths?: number;
  reminderDays: number;
  active: boolean;
}): TypeValues {
  return {
    name: type?.name ?? '',
    description: type?.description ?? '',
    defaultValidityMonths: type?.defaultValidityMonths?.toString() ?? '',
    reminderDays: (type?.reminderDays ?? DEFAULT_REMINDER_DAYS).toString(),
    active: type?.active ?? true,
  };
}

export function typeBody(values: TypeValues, version?: number): QualificationTypeRequest {
  const description = values.description.trim();
  const validity = values.defaultValidityMonths.trim();
  return {
    name: values.name.trim(),
    ...(description ? { description } : {}),
    ...(validity ? { defaultValidityMonths: Number(validity) } : {}),
    reminderDays: Number(values.reminderDays.trim()),
    active: values.active,
    ...(version !== undefined ? { version } : {}),
  };
}

/** A whole number within the limits, written without anything else. */
export function isWholeNumber(text: string, min: number, max: number): boolean {
  if (!/^\d+$/.test(text.trim())) return false;
  const value = Number(text.trim());
  return value >= min && value <= max;
}
