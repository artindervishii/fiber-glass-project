import type { components } from '@/api/schema';

export type Problem = components['schemas']['Problem'];
export type ErrorCode = Problem['code'];
export type FieldError = components['schemas']['FieldError'];
export type FieldErrorCode = FieldError['code'];

export type ApiErrorKind =
  /** 4xx with a problem body: show the localized `code`. */
  | 'http'
  /** 5xx or a body that is not a problem. */
  | 'server'
  /** No answer (offline, DNS, connection refused). */
  | 'network'
  | 'timeout';

/** Error thrown by the API layer. Never carries or shows the backend's `detail`. */
export class ApiError extends Error {
  override name = 'ApiError';
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly code?: ErrorCode;
  readonly fieldErrors: FieldError[];
  readonly reference?: string;
  readonly remainingAttempts?: number;

  constructor(init: {
    kind: ApiErrorKind;
    status?: number;
    code?: ErrorCode;
    fieldErrors?: FieldError[];
    reference?: string;
    remainingAttempts?: number;
    cause?: unknown;
  }) {
    super(init.code ?? init.kind, { cause: init.cause });
    this.kind = init.kind;
    this.status = init.status ?? 0;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? [];
    this.reference = init.reference;
    this.remainingAttempts = init.remainingAttempts;
  }

  /** The browser's session has ended (the dashboard server could not refresh it). */
  get isSessionEnded(): boolean {
    return this.status === 401;
  }

  /** Someone else saved the record first (409 CONFLICT): show the "record changed elsewhere" reload dialog. */
  get isConflict(): boolean {
    return this.code === 'CONFLICT';
  }

  get isConnectivity(): boolean {
    return this.kind === 'network' || this.kind === 'timeout';
  }

  /**
   * The request did not reach a working backend: no connection, a timeout, or the dashboard server answering
   * 502/503/504 because the backend is down. Shown as "Connection problem" rather than as a refusal.
   */
  get isUnreachable(): boolean {
    return this.isConnectivity || this.status === 502 || this.status === 503 || this.status === 504;
  }

  static fromProblem(status: number, body: unknown): ApiError {
    const problem = (typeof body === 'object' && body !== null ? body : {}) as Partial<Problem>;
    const hasCode = typeof problem.code === 'string';
    const kind: ApiErrorKind = status >= 500 || !hasCode ? 'server' : 'http';
    return new ApiError({
      kind,
      status,
      code: hasCode ? problem.code : undefined,
      fieldErrors: Array.isArray(problem.fieldErrors) ? problem.fieldErrors : [],
      reference: typeof problem.reference === 'string' ? problem.reference : undefined,
      remainingAttempts:
        typeof problem.remainingAttempts === 'number' ? problem.remainingAttempts : undefined,
    });
  }

  static fromThrown(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      return new ApiError({ kind: 'timeout', cause: error });
    }
    return new ApiError({ kind: 'network', cause: error });
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
