import { onlineManager } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

/** Stable error codes from the backend (CLAUDE.md "API contract"). */
export const API_ERROR_CODES = [
  'VALIDATION_FAILED',
  'AUTH_INVALID_CREDENTIALS',
  'AUTH_ACCOUNT_LOCKED',
  'AUTH_ACCOUNT_DISABLED',
  'AUTH_TOKEN_EXPIRED',
  'AUTH_TOKEN_INVALID',
  'AUTH_REFRESH_INVALID',
  'AUTH_PASSWORD_CHANGE_REQUIRED',
  'AUTH_TEMPORARY_PASSWORD_EXPIRED',
  'AUTH_RESET_TOKEN_INVALID',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'ATTENDANCE_INVALID_TRANSITION',
  'ATTENDANCE_SESSION_ALREADY_OPEN',
  'ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE',
  'CORRECTION_INVALID',
  'CORRECTION_NOT_PENDING',
  'LEAVE_INSUFFICIENT_BALANCE',
  'LEAVE_OVERLAP',
  'LEAVE_INVALID_RANGE',
  'LEAVE_NOT_CANCELLABLE',
  'DOCUMENT_TOO_LARGE',
  'DOCUMENT_TYPE_NOT_ALLOWED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * - `http`: the server answered with an error status (see `status` / `code`);
 * - `server`: 5xx or an unreadable answer: the server is having trouble;
 * - `network`: the device is offline: the request never left the phone;
 * - `unreachable`: the device is online but our server didn't take the connection (refused, unknown
 *   host, connect timeout): the backend or the way to it is down, not the phone's internet;
 * - `timeout`: connected, but no answer within the request timeout;
 * - `config`: the app has no backend URL (release build without EXPO_PUBLIC_API_URL).
 */
export type ApiErrorKind = 'http' | 'server' | 'network' | 'unreachable' | 'timeout' | 'config';

export interface FieldError {
  field: string;
  code: string;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly code: ApiErrorCode | null;
  readonly fieldErrors: FieldError[];
  readonly reference: string | null;
  /** Sign-in attempts left before the account locks (only on AUTH_INVALID_CREDENTIALS, when the server sends it). */
  readonly remainingAttempts: number | null;

  constructor(init: {
    kind: ApiErrorKind;
    status?: number;
    code?: ApiErrorCode | null;
    fieldErrors?: FieldError[];
    reference?: string | null;
    remainingAttempts?: number | null;
    cause?: unknown;
  }) {
    // The message is for logs only; users see a localized text from `errorMessage()`.
    super(
      `ApiError(${init.kind}${init.status ? ` ${init.status}` : ''}${init.code ? ` ${init.code}` : ''})`,
      {
        cause: init.cause,
      },
    );
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status ?? 0;
    this.code = init.code ?? null;
    this.fieldErrors = init.fieldErrors ?? [];
    this.reference = init.reference ?? null;
    this.remainingAttempts = init.remainingAttempts ?? null;
  }

  /** True when the request never reached the server or got no answer; worth retrying later. */
  get isConnectivity(): boolean {
    return this.kind === 'network' || this.kind === 'unreachable' || this.kind === 'timeout';
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}

function asFieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (item && typeof item === 'object') {
      const { field, code } = item as Record<string, unknown>;
      if (typeof field === 'string' && typeof code === 'string') return [{ field, code }];
    }
    return [];
  });
}

/** Builds an ApiError from an HTTP error status and its (possibly problem+json) body. */
export function apiErrorFromResponse(status: number, body: unknown): ApiError {
  const problem = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const code = isApiErrorCode(problem.code) ? problem.code : null;
  const reference = typeof problem.reference === 'string' ? problem.reference : null;
  const kind: ApiErrorKind = status >= 500 && code !== 'INTERNAL_ERROR' && !reference ? 'server' : 'http';
  const remainingAttempts =
    typeof problem.remainingAttempts === 'number' && Number.isFinite(problem.remainingAttempts)
      ? problem.remainingAttempts
      : null;
  return new ApiError({
    kind,
    status,
    code,
    reference,
    remainingAttempts,
    fieldErrors: asFieldErrors(problem.fieldErrors),
  });
}

/**
 * Normalises anything thrown by fetch or our code into an ApiError. `deviceOnline` defaults to
 * NetInfo's view through TanStack's online manager (wired in `wireQueryManagers`).
 */
export function toApiError(error: unknown, deviceOnline: boolean = onlineManager.isOnline()): ApiError {
  if (isApiError(error)) return error;
  if (error instanceof Error && error.name === 'AbortError')
    return new ApiError({ kind: 'timeout', cause: error });
  // fetch rejects with a TypeError ("Network request failed", or "timed out" after the connect timeout)
  // when it gets no connection. With the phone online, that is our server, not the phone's internet.
  return new ApiError({ kind: deviceOnline ? 'unreachable' : 'network', cause: error });
}

export const FIELD_ERROR_CODES = [
  'REQUIRED',
  'INVALID',
  'INVALID_FORMAT',
  'TOO_SHORT',
  'TOO_LONG',
  'TOO_SMALL',
  'TOO_LARGE',
  'NOT_ALLOWED',
  'INCORRECT',
  'TOO_MANY',
] as const;
export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

export type ErrorMessageKey = `code.${ApiErrorCode}` | 'network' | 'timeout' | 'server' | 'unknown';

/** i18n key in the `errors` namespace for any error; the raw server text is never shown. */
export function errorMessageKey(error: unknown): ErrorMessageKey {
  if (!isApiError(error)) return 'unknown';
  if (error.code) return `code.${error.code}`;
  switch (error.kind) {
    case 'network':
    case 'config':
      return 'network';
    case 'timeout':
      return 'timeout';
    case 'unreachable':
    case 'server':
      return 'server';
    default:
      return error.status >= 500 ? 'server' : 'unknown';
  }
}

export function errorMessage(error: unknown, t: TFunction<'errors'>): string {
  return t(errorMessageKey(error));
}

/** Localized message for a server field error code; unknown codes get a generic hint. */
export function fieldErrorMessage(code: string, t: TFunction<'errors'>): string {
  const known = (FIELD_ERROR_CODES as readonly string[]).includes(code);
  return known ? t(`field.${code as FieldErrorCode}`) : t('field.default');
}
